/**
 * Nextcloud Modern View: keyboard focus for the message body, without the scroll jump.
 *
 * Core binds the body wrapper with "hasfocus: messageDomFocused", and gives the reading pane
 * the keyboard on the first click in it (MessageView.js onBuild). hasfocus calls el.focus(),
 * and the browser then scrolls #messageItem to bring that tall element into view: the header
 * details just opened and the attachment strip moved out of sight on that first click.
 * The template binds "initDom: mvBodyFocusInit" instead; this file keeps messageDomFocused
 * and the element's focus in step both ways, as hasfocus did, but focuses with preventScroll.
 */
(rl => {
	if (!rl) {
		return;
	}

	NcModernView.onView('MailMessageView', view => {
		let body = null;
		const isFocused = () => !!body && body.ownerDocument.activeElement === body;

		view.mvBodyFocusInit = el => {
			body = el;
			const sync = NcModernView.safe('mvBodyFocus sync', () => view.messageDomFocused(isFocused()));
			['focus', 'blur'].forEach(type => el.addEventListener(type, sync));
		};

		view.messageDomFocused.subscribe(NcModernView.safe('mvBodyFocus', value => {
			if (body && !!value !== isFocused()) {
				value ? body.focus({ preventScroll: true }) : body.blur();
			}
		}));
	});

})(window.rl);
