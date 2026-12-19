/**
 * Nextcloud Modern View: "Moved to Trash · Undo", like Outlook and Gmail.
 *
 * Every move (Delete to Trash, Archive, Spam, Not spam, the Move menu, drag to a folder) ends in
 * core's MessageMove request. The plugin's server side (undo-move.php) adds where the messages went
 * to its answer as "mvUndo"; without it (nothing moved, or not sure which messages) there is no
 * message. Permanent deletes and copies use other requests, so they never offer it.
 * Ctrl+Z does the same as the button while the message is on screen. Styles: css/undo.css.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		SHOW_MS = 10000, // how long the undo stays on offer
		DONE_MS = 4000,
		t = (key, values) => NcModernView.t(key, values),
		folderName = fullName => {
			const folder = NcModernView.findFolder(fullName);
			return folder ? (folder.localName?.() || folder.name()) : fullName;
		};

	let toast, pending, timer, lifetime = 0;

	const hide = () => {
		clearTimeout(timer);
		pending = null;
		toast && (toast.hidden = true);
	};
	const startTimer = () => {
		clearTimeout(timer);
		timer = setTimeout(hide, lifetime);
	};

	const build = () => {
		toast = Element.fromHTML('<div class="mv-undo" role="status" hidden><span></span>'
			+ '<button type="button" class="mv-undo-btn" data-mv-key="mod+Z"></button>'
			+ '<button type="button" class="mv-undo-x"><i class="mi mi-close"></i></button></div>');
		const [, button, close] = toast.children;
		button.textContent = button.title = t('UNDO');
		close.title = rl.i18n('GLOBAL/CLOSE');
		button.addEventListener('click', undo);
		close.addEventListener('click', hide);
		// it doesn't disappear under the pointer
		toast.addEventListener('mouseenter', () => clearTimeout(timer));
		toast.addEventListener('mouseleave', () => toast.hidden || startTimer());
		(document.getElementById('rl-app') || document.body).append(toast);
	};

	const show = (text, ms, info) => {
		toast || build();
		pending = info || null;
		lifetime = ms;
		toast.children[0].textContent = text;
		toast.children[1].hidden = !info;
		toast.hidden = false;
		startTimer();
	};

	// the folder counts core changed for the move, the other way round; the open list is reloaded
	const refresh = (info, moved) => {
		const source = NcModernView.findFolder(info.from), target = NcModernView.findFolder(info.to),
			store = rl.app.messageList;
		[source, target].forEach(folder => folder && (folder.etag = ''));
		source?.totalEmails(source.totalEmails() + moved);
		source?.unreadEmails(source.unreadEmails() + info.unseen.length);
		target?.totalEmails(Math.max(0, target.totalEmails() - moved));
		[info.from, info.to].includes(store().folder) && store.reload(false, true);
	};

	const undone = (info, error, data) => {
		const moved = error ? 0 : data?.Result?.moved || 0, total = info.uids.length;
		if (!moved) {
			show(t('UNDO_FAILED', { FOLDER: folderName(info.to) }), SHOW_MS);
			return;
		}
		show(moved < total
			? t('UNDO_PARTIAL', { N: moved.toLocaleString(), M: total.toLocaleString(), FOLDER: folderName(info.from) })
			: t('UNDO_DONE', { FOLDER: folderName(info.from) }), DONE_MS);
		refresh(info, moved);
	};

	const undo = NcModernView.safe('undo', () => {
		const info = pending;
		if (!info) {
			return;
		}
		show(t('UNDO_BUSY'), 60000);
		rl.pluginRemoteRequest(
			NcModernView.safe('undo answer', (error, data) => undone(info, error, data)),
			'NcmvUndoMove',
			{ ...info, uids: info.uids.join(','), unseen: info.unseen.join(',') },
			60000
		);
	});

	const offer = NcModernView.safe('undo offer', (error, data) => {
		const info = error ? null : data?.mvUndo, n = info?.uids?.length;
		// a newer move that can't be undone must not leave the previous one's button standing
		n ? show(1 < n
			? t('UNDO_MOVED_N', { N: n.toLocaleString(), FOLDER: folderName(info.to) })
			: t('UNDO_MOVED', { FOLDER: folderName(info.to) }), SHOW_MS, info) : toast && hide();
	});

	// core's own answer handler runs first and unchanged
	const wrapRequest = () => {
		const remote = rl.app?.Remote, orig = remote?.request;
		if (!orig || orig.mvWrapped) {
			return;
		}
		remote.request = function(action, callback, ...rest) {
			return orig.call(this, action, 'MessageMove' === action ? (...args) => {
				callback?.(...args);
				offer(...args);
			} : callback, ...rest);
		};
		remote.request.mvWrapped = true;
	};

	NcModernView.onView('MailMessageList', () => {
		wrapRequest();
		window.shortcuts?.add('z', 'meta', ['MessageList', 'FolderList', 'MessageView'], () => {
			if (pending && !document.activeElement?.matches('input, textarea, [contenteditable]')) {
				undo();
				return false;
			}
		});
	});

})(window.rl);
