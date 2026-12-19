/**
 * Nextcloud Modern View: "Unsubscribe" next to the sender, for mailing lists.
 *
 * Core's unsubscribe() sends a one-click request (RFC 8058) from the server straight away, or
 * returns true so that the link is followed. A visible link is easily clicked by accident, so the
 * one-click request is confirmed first (core's Ask popup). Not offered in the Spam folder:
 * unsubscribing tells a spammer that the address is read.
 */
(rl => {
	if (!rl) {
		return;
	}

	NcModernView.onView('MailMessageView', view => {
		// the address comes from a mail header: only link to what an unsubscribe link can be
		view.mvUnsubLink = NcModernView.computed('mvUnsubLink', () => view.isSpamFolder?.() ? ''
			: (view.message()?.unsubsribeLinks?.() || []).find(link => /^(https?|mailto):/i.test(link)) || '', '');

		view.mvUnsubscribe = () => {
			const message = view.message();
			if (!message?.unsubscribeOneClick) {
				return true; // follow the link
			}
			const from = message.from?.[0];
			// core binds the question with html:
			rl.app.ask.showModal([
				NcModernView.esc(NcModernView.t('UNSUBSCRIBE_ASK', { SENDER: from?.name || from?.email || '' })),
				NcModernView.safe('unsubscribe', () => view.unsubscribe())
			]);
			return false;
		};
	});

})(window.rl);
