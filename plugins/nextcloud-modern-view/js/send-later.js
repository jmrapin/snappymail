/**
 * Nextcloud Modern View: "Send later" beside Send, also sent when SnappyMail is closed.
 *
 * The "send-later" plugin has the window with the times and saves the message in the folder
 * "Scheduled"; it only sends while SnappyMail is open. Its button in the compose template is replaced
 * by ours, which first makes sure that the server can send by itself (send-later.php). That works with
 * the password in the user's Nextcloud settings; without a working one it asks for an app password
 * (js/send-later-password.js). Without that plugin there is no button.
 * The toolbar is js/compose.js's, so this file loads after it.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		safe = NcModernView.safe;

	let state = {};

	// css/send-later.css hides "only sent while SnappyMail is open" and shows our lines instead
	const setState = result => {
		state = result || {};
		document.documentElement.classList.toggle('mv-later-ready', !!state.ready);
		document.documentElement.classList.toggle('mv-later-own', !!state.own);
	};

	const askState = (view, done) => {
		view.mvLaterChecking(true);
		rl.pluginRemoteRequest(safe('send later state', (error, data) => {
			view.mvLaterChecking(false);
			done(error ? null : data?.Result);
		}), 'NcmvLaterState', {}, 60000); // may sign in twice at the mail server
	};

	// the plugin's own button handler: checks recipients and attachments, then opens its window
	const chooseTime = view => NcModernView.attachReminder(view, () => view.sendLaterClick?.());

	const sendLater = safe('send later', view => {
		if (view.mvLaterChecking() || view.sending() || view.saving()) {
			return;
		}
		askState(view, result => {
			// the compose window may be closed by now
			if (!view.modalVisible()) {
				return;
			}
			if (!result) {
				view.sendError(true);
				view.sendErrorDesc(t('LATER_STATE_FAILED'));
				return;
			}
			setState(result);
			// not possible: the plugin's window says that SnappyMail must be open
			result.ready || !result.possible ? chooseTime(view) : NcModernView.laterPassword(result, saved => {
				setState(saved);
				chooseTime(view);
			});
		});
	});

	const forget = () => {
		const toast = NcModernView.toast();
		rl.pluginRemoteRequest(safe('app password removed', (error, data) => {
			const gone = !error && data?.Result && !data.Result.own;
			gone && setState(data.Result);
			toast.show(t(gone ? 'LATER_FORGOTTEN' : 'LATER_NOT_FORGOTTEN'), 5000);
		}), 'NcmvLaterForget', {}, 60000);
	};

	const askForget = () => NcModernView.ask({
		title: t('LATER_FORGET_TITLE'),
		text: t(state.waiting ? 'LATER_FORGET_WAITING' : 'LATER_FORGET_TEXT', { N: state.waiting }),
		yes: t('LATER_FORGET'),
		no: rl.i18n('GLOBAL/CANCEL'),
		onYes: forget
	});

	NcModernView.onView('PopupsCompose', view => {
		view.mvLaterChecking = ko.observable(false);
		view.mvLaterWait = NcModernView.computed('send later wait', () => view.sending() || view.mvLaterChecking(), false);
		view.mvSendLater = () => sendLater(view);
		view.mvSendLaterTitle = t('LATER_BUTTON');
		document.getElementById('PopupsCompose')?.content.querySelector('.send-later-btn')?.replaceWith(
			Element.fromHTML(`<a href="#" class="mv-cp-later" data-bind="click: mvSendLater,
				css: { disabled: mvLaterWait }, attr: { title: mvSendLaterTitle }"><i class="mi mi-schedule"></i></a>`));
	});

	NcModernView.onBuild('PopupsSendLater', (view, dom) => {
		const foot = Element.fromHTML('<div class="mv-later-foot"><p></p><button type="button"></button></div>'),
			button = foot.querySelector('button');
		foot.querySelector('p').textContent = t('LATER_READY');
		button.textContent = t('LATER_FORGET');
		button.addEventListener('click', () => {
			view.close();
			askForget();
		});
		dom.querySelector('.send-later')?.append(foot);
	});

})(window.rl);
