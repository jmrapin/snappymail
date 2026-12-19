/**
 * Nextcloud Modern View: "Sending · Undo" for a few seconds after Send, like Outlook and Gmail.
 *
 * The server does the waiting (undo-send.php), so the message also goes out when this page is
 * closed meanwhile. Core's SendMessage request gets an id and simply takes longer; a second request
 * (NcmvSendState) tells when the server has the message safely in Drafts. Only then the compose
 * window closes. Until then it stays open, and core already warns when the page is closed with a
 * window open.
 *
 * The closed window keeps its contents (core's "inEdit", made for picking contacts), so Undo brings
 * back exactly the same window. If another message was started in it, the first one is in Drafts.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		HOLD_MS = 10000, // undo-send.php: $iSendHoldSeconds
		DRAFTS = 3, // core's FolderType.Drafts
		DONE_MS = 4000,
		LONG_MS = 15000,
		t = (key, values) => NcModernView.t(key, values),
		randomId = () => [...crypto.getRandomValues(new Uint8Array(16))]
			.map(n => n.toString(16).padStart(2, '0')).join('');

	// view: the compose window; inWindow: the send whose message is (still) in it
	let view, inWindow;

	const draftsFolder = () => {
		const find = list => {
			for (const folder of list || []) {
				const found = DRAFTS === folder.type?.() ? folder.fullName : find(folder.subFolders?.());
				if (found) {
					return found;
				}
			}
			return '';
		};
		return find(rl.app.folderList?.());
	};

	const refreshFolders = names => names.forEach(name => {
		const folder = NcModernView.findFolder(name), store = rl.app.messageList;
		folder && (folder.etag = '');
		name && name === store?.().folder && store.reload(false, true);
	});

	// core empties a closing window unless "inEdit" is set
	const hideWindow = () => {
		const inEdit = view.constructor.inEdit;
		if (!view.modalVisible()) {
			inEdit(false);
		} else {
			const sub = view.modalVisible.subscribe(visible => {
				if (!visible) {
					sub.dispose();
					inEdit(false);
				}
			});
			inEdit(true);
			view.close();
		}
	};
	const showWindow = () => {
		view.sending(false);
		if (!view.modalVisible()) {
			view.constructor.inEdit(true);
			view.constructor.showModal([]);
		}
	};

	// the user took it back, and the server confirmed that it was not sent
	const giveBack = send => {
		if (send.returned) {
			return;
		}
		send.returned = true;
		if (inWindow === send) {
			inWindow = null;
			send.toast.remove();
			showWindow();
		} else {
			send.toast.show(t('SEND_IN_DRAFTS'), LONG_MS);
		}
		refreshFolders([send.drafts]);
	};

	const undo = send => {
		send.undoing = true;
		send.toast.show(t('UNDO_BUSY'), 0);
		rl.pluginRemoteRequest(NcModernView.safe('undo send answer', (error, data) => {
			if (!error && data?.Result?.cancelled) {
				giveBack(send);
			} else if (!send.done) {
				send.toast.show(t('SEND_TOO_LATE'), 0);
			}
		}), 'NcmvSendUndo', { id: send.id }, 15000);
	};

	// the server has the message: from here on it goes out without us
	const held = (send, state) => {
		send.held = true;
		if (inWindow === send) {
			view.draftsFolder(state.folder);
			view.draftUid(state.uid);
			hideWindow();
		}
		send.toast.show(t('SENDING'), 0, { label: t('UNDO'), run: () => undo(send) });
		setTimeout(() => send.done || send.undoing || send.toast.show(t('SENDING'), 0), state.seconds * 1000);
	};

	const askState = send => send.done || rl.pluginRemoteRequest(NcModernView.safe('send state', (error, data) => {
		if (!send.done) {
			!error && data?.Result?.held ? held(send, data.Result) : setTimeout(() => askState(send), 500);
		}
	}), 'NcmvSendState', { id: send.id }, 15000);

	// a message whose window is closed, or used for another one
	const finishHeld = (send, coreAnswer, error, data) => {
		if (!error) {
			send.toast.show(t('SENT'), DONE_MS);
		} else if (data instanceof Error) {
			// no answer at all: the server may well have sent it, so don't invite to send it twice
			send.toast.show(t('SEND_NO_ANSWER'), LONG_MS);
		} else if (inWindow === send) {
			// core's answer handler shows the error in the window
			inWindow = null;
			send.toast.remove();
			coreAnswer();
			showWindow();
			return;
		} else {
			send.toast.show(t('SEND_FAILED'), 0);
		}
		if (inWindow === send) {
			inWindow = null;
			error || coreAnswer();
			view.reset();
		}
	};

	const finish = (send, coreAnswer, error, data) => {
		send.done = true;
		if (error && 'mv-cancelled' === data?.messageAdditional) {
			giveBack(send);
			return;
		}
		if (send.held) {
			finishHeld(send, coreAnswer, error, data);
		} else {
			// sent without a wait: all as core does it
			inWindow === send && (inWindow = null);
			coreAnswer();
		}
		refreshFolders([send.drafts, send.sent]);
	};

	const start = params => {
		const send = { id: randomId(), drafts: draftsFolder(), sent: params.saveFolder, toast: NcModernView.toast() };
		inWindow = send;
		return send;
	};

	const wrapRequest = () => {
		const remote = rl.app?.Remote, orig = remote?.request;
		if (!orig || orig.mvSendWrapped) {
			return;
		}
		remote.request = function(action, callback, params, timeout, ...rest) {
			// core repeats a request (with our id already in it) after asking for the crypt key
			const send = 'SendMessage' === action && !params.mvSend && draftsFolder() && start(params);
			if (!send) {
				return orig.call(this, action, callback, params, timeout, ...rest);
			}
			const result = orig.call(this, action, (error, data, ...more) =>
				NcModernView.safe('send answer', finish)(send, () => callback?.(error, data, ...more), error, data),
			{ ...params, mvSend: send.id, mvDrafts: send.drafts }, (timeout || 30000) + HOLD_MS, ...rest);
			askState(send);
			return result;
		};
		// js/undo.js checks its own mark the same way
		Object.assign(remote.request, orig, { mvSendWrapped: true });
	};

	NcModernView.onBuild('PopupsCompose', vm => {
		view = vm;
		// core calls this when the window is emptied for another message
		const reset = vm.reset;
		vm.reset = function(...args) {
			inWindow = null;
			return reset.apply(this, args);
		};
		wrapRequest();
	});

})(window.rl);
