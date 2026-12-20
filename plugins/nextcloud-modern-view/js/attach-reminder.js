/**
 * Nextcloud Modern View: "Did you forget the attachment?" when a message says there is one.
 *
 * Runs before core's sendCommand (the Send button and Ctrl+Enter) and before "Send later"
 * (js/send-later.js). Only the user's own text counts: quoted and forwarded messages and the signature
 * ("this email and any attachments …") are left out. The words are in langs/*.json (ATTACH_WORDS), so
 * a translation can bring its own.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		squeeze = text => text.replace(/\s+/g, ' ').trim(),
		escapeRegExp = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

	// a space matches any white space, ' also the typographic one
	const pattern = word => escapeRegExp(word.trim()).replace(/ /g, '\\s+').replace(/'/g, '[\'’]'),
		words = () => new RegExp('(?<![\\p{L}\\p{N}])(?:' + t('ATTACH_WORDS').split(',').map(pattern).join('|')
			+ ')(?![\\p{L}\\p{N}])', 'iu');

	// markup → inert DOM (nothing loads or runs in a template)
	const parse = html => {
		const tpl = document.createElement('template');
		// or the last word of one line and the first of the next become one
		tpl.innerHTML = html.replace(/<(?:br|\/?(?:p|div|li|td|h\d))\b/gi, ' $&');
		return tpl.content;
	};

	// the forwarded message follows core's title line (Compose.js), in no element of its own
	const cutForwarded = (root, title) => {
		const line = [...root.querySelectorAll('p, div')]
			.find(el => squeeze(el.textContent) === title);
		while (line?.nextSibling) {
			line.nextSibling.remove();
		}
	};

	const signatureText = view => {
		const signature = view.currentIdentity?.()?.signature?.() || '';
		return squeeze(signature.startsWith(':HTML:') ? parse(signature.slice(6)).textContent : signature);
	};

	// { text, picture }: what the user wrote, and whether there is a picture in it
	const ownContent = view => {
		const editor = view.oEditor, data = editor?.getData() || '',
			title = squeeze(rl.i18n('COMPOSE/FORWARD_MESSAGE_TOP_TITLE')),
			signature = signatureText(view);
		let text, picture = false;
		if (editor?.isPlain()) {
			text = squeeze(data.split(title)[0].replace(/^>.*$/gm, ''));
		} else {
			const root = parse(data);
			root.querySelectorAll('blockquote, .rl-signature, style, script').forEach(el => el.remove());
			cutForwarded(root, title);
			text = squeeze(root.textContent);
			picture = !!root.querySelector('img');
		}
		signature && (text = text.replace(signature, ' '));
		return { text: text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' '), picture };
	};

	const hasRecipient = view => [view.to, view.cc, view.bcc].some(field => field?.().trim()),
		hasFile = view => view.attachments().some(item => item && !item.isInline);

	// the word that promises an attachment, or '' when there is nothing to ask
	const missing = NcModernView.safe('attachment reminder', view => {
		if (!view.sendCommand.canExecute() || !hasRecipient(view) || hasFile(view)) {
			return '';
		}
		const { text, picture } = ownContent(view),
			// "Re: attached plan" is somebody else's subject
			subject = view.aDraftInfo || view.sInReplyTo ? '' : view.subject?.() || '';
		return picture ? '' : (subject + ' \n ' + text).match(words())?.[0] || '';
	}, '');

	// runs send(), after a question when an attachment seems to be missing
	const remind = NcModernView.attachReminder = (view, send) => {
		const word = missing(view);
		return word ? NcModernView.ask({
			title: t('ATTACH_TITLE'),
			text: t('ATTACH_TEXT', { WORD: squeeze(word) }),
			yes: t('ATTACH_SEND'),
			no: t('ATTACH_BACK'),
			onYes: send
		}) : send();
	};

	NcModernView.onView('PopupsCompose', view => {
		const send = view.sendCommand;
		if (!send || send.mvWrapped) {
			return;
		}
		view.sendCommand = (...args) => remind(view, () => send(...args));
		view.sendCommand.canExecute = send.canExecute;
		view.sendCommand.mvWrapped = true;
	});

})(window.rl);
