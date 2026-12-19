/**
 * Nextcloud Modern View: one flag icon for "flagged" everywhere (action bar, message header, list).
 *
 * Core draws a ☆ / ★ in each list row with CSS (.flagParent::after). The rows get the same outline
 * and filled flag icons as the bar instead; css/flag.css hides the star and shows the right one
 * from core's row classes (msgflag-\flagged, hasFlaggedSubMessage). Core handles the clicks on
 * .flagParent itself, in the list and in the header, so that class stays.
 * Core's MailMessageList template is NOT replaced, only patched here while it is still unbound.
 */
(rl => {
	if (!rl) {
		return;
	}

	document.getElementById('MailMessageList')?.content.querySelectorAll('.messageListItem .flagParent')
		.forEach(cell => {
			cell.classList.add('mv-flag-cell');
			cell.append(
				Element.fromHTML('<i class="mi mi-flag"></i>'),
				Element.fromHTML('<i class="mi mi-flag-fill"></i>')
			);
		});

	NcModernView.onView('MailMessageView', view => {
		view.mvFlagIcon = NcModernView.computed('mvFlagIcon',
			() => view.message()?.isFlagged() ? 'mi-flag-fill' : 'mi-flag', 'mi-flag');
	});

})(window.rl);
