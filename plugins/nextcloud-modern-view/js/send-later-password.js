/**
 * Nextcloud Modern View: the window that asks for a mailcow app password, so that the server can
 * send scheduled messages while SnappyMail is closed (js/send-later.js, send-later-password.php).
 * Only used when the user's Nextcloud settings have no working password for the mailbox.
 *
 *   NcModernView.laterPassword(state, done)   state: the NcmvLaterState answer; done(new state)
 *
 * A plain <dialog> and not a core popup: core's popups need a template and a view, and this is one
 * field. showModal() puts it above the compose window, which is a modal dialog itself.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		PROBLEMS = ['MAIN_PASSWORD', 'IMAP_REFUSED', 'SMTP_REFUSED', 'NO_CONNECTION'],
		t = (key, values) => NcModernView.t(key, values),
		safe = NcModernView.safe;

	const build = state => {
		const dialog = Element.fromHTML(`<dialog class="mv-later-pass"><form>
				<h3></h3>
				<p class="mv-later-why"></p>
				<ol><li></li><li></li><li></li></ol>
				<input type="password" name="password" autocomplete="off" maxlength="200" required>
				<p class="mv-later-problem" role="alert"></p>
				<p class="mv-later-stored"></p>
				<div class="mv-later-buttons"><button type="button"></button><button type="submit"></button></div>
			</form></dialog>`),
			text = (selector, value) => dialog.querySelector(selector).textContent = value,
			steps = dialog.querySelectorAll('li'),
			why = { saved: 'LATER_WHY_SAVED', own: 'LATER_WHY_REFUSED' }[state.refused] || 'LATER_WHY';
		text('h3', t('LATER_TITLE'));
		text('.mv-later-why', t(why, { EMAIL: state.email }));
		['LATER_STEP_OPEN', 'LATER_STEP_ADD', 'LATER_STEP_PASTE'].forEach((key, i) => steps[i].textContent = t(key));
		text('.mv-later-stored', t('LATER_STORED'));
		text('[type="button"]', rl.i18n('GLOBAL/CANCEL'));
		text('[type="submit"]', t('LATER_SAVE'));
		dialog.querySelector('input').setAttribute('aria-label', t('LATER_PASSWORD'));
		return dialog;
	};

	const setBusy = (dialog, busy) => {
		const submit = dialog.querySelector('[type="submit"]');
		submit.disabled = dialog.querySelector('input').readOnly = busy;
		submit.textContent = t(busy ? 'LATER_CHECKING' : 'LATER_SAVE');
	};

	const send = (dialog, done) => {
		const input = dialog.querySelector('input'), problem = dialog.querySelector('.mv-later-problem'),
			password = input.value.trim();
		if (!password) {
			return;
		}
		problem.textContent = '';
		setBusy(dialog, true);
		rl.pluginRemoteRequest(safe('app password answer', (error, data) => {
			const result = error ? null : data?.Result;
			// closed meanwhile: the password is saved, but the user doesn't want to go on now
			if (!dialog.open) {
				return;
			}
			setBusy(dialog, false);
			if (result?.ready) {
				dialog.close();
				done(result);
			} else {
				problem.textContent = t('LATER_' + (PROBLEMS.includes(result?.problem) ? result.problem : 'NOT_SAVED'));
				input.select();
			}
		}), 'NcmvLaterPassword', { password }, 60000); // two sign-ins at the mail server
	};

	NcModernView.laterPassword = (state, done) => {
		const dialog = build(state);
		dialog.querySelector('form').addEventListener('submit', e => {
			e.preventDefault();
			dialog.querySelector('[type="submit"]').disabled || send(dialog, done);
		});
		dialog.querySelector('[type="button"]').addEventListener('click', () => dialog.close());
		// or Esc, Ctrl+Enter … would also work on the compose window behind it
		['keydown', 'keyup', 'keypress'].forEach(type => dialog.addEventListener(type, e => e.stopPropagation()));
		dialog.addEventListener('close', () => dialog.remove());
		(document.getElementById('rl-app') || document.body).append(dialog);
		dialog.showModal();
		dialog.querySelector('input').focus();
	};

})(window.rl);
