/**
 * Nextcloud Modern View: the first words of a message under its subject in the message list.
 *
 * Core already asks the mail server for them (IMAP PREVIEW, RFC 8970) and shows them only as the
 * row's tooltip (message.preview). Without that capability, or for an encrypted message, the line
 * stays empty and css/row-preview.css hides it.
 * Core's MailMessageList template is NOT replaced, only patched here while it is still unbound.
 */
(rl => {
	if (!rl) {
		return;
	}

	// newsletters pad their preview with invisible characters so that no body text follows it
	const INVISIBLE = /\u00ad|\u034f|\u061c|\u180e|[\u200b\u200c\u200e\u200f\u2060-\u2064\ufeff]/g;

	const preview = msg => msg.encrypted?.()
		? ''
		: (msg.preview || '').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim();

	document.getElementById('MailMessageList')?.content.querySelectorAll('.messageListItem .senderParent')
		.forEach(sender => sender.parentNode.append(
			Element.fromHTML('<div class="mv-row-preview" data-bind="text: $root.mvRowPreview($data)"></div>')));

	NcModernView.onView('MailMessageList', view => {
		view.mvRowPreview = NcModernView.safe('row preview', preview, '');
	});

})(window.rl);
