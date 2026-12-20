/**
 * Nextcloud Modern View: what "Saved replies" (js/saved-replies.js) reads from and puts into the
 * compose window's editor.
 *
 * Depends on core's compose view (oEditor, a HtmlEditor) holding a SquireUI: "squire" for HTML mode,
 * the textarea "plain" for plain text and source mode. Replies are kept as HTML in every case.
 */
(rl => {
	if (!rl) {
		return;
	}

	const inner = node => {
		const div = document.createElement('div');
		div.append(node);
		// pictures of the mail itself (cid, attachment links) would be broken in another mail
		div.querySelectorAll('img').forEach(img =>
			/^(https?:|data:image)/i.test(img.getAttribute('src') || '') || img.remove());
		return div;
	};

	// empty lines at both ends belong to the mail, not to the reply
	const trimLines = div => {
		const empty = node => node && !node.textContent.trim() && !node.querySelector?.('img,hr,table');
		while (empty(div.firstChild)) {
			div.firstChild.remove();
		}
		while (empty(div.lastChild)) {
			div.lastChild.remove();
		}
		return div.innerHTML;
	};

	// Nothing selected: the user's own text, so without the signature, and without the quoted mail and
	// core's "On … wrote:" line (a <p>) before it
	const ownText = root => {
		const div = inner(root.cloneNode(true)), body = div.firstChild,
			quote = body.querySelector(':scope > blockquote');
		if (quote) {
			const intro = quote.previousElementSibling, first = 'P' === intro?.nodeName ? intro : quote;
			while (first.nextSibling) {
				first.nextSibling.remove();
			}
			first.remove();
		}
		body.querySelectorAll('.rl-signature').forEach(node => node.remove());
		return body;
	};

	const plainSelection = area => area.value.slice(area.selectionStart, area.selectionEnd);

	NcModernView.replyText = {
		// null when the editor is not core's own
		editor: view => {
			const ui = view.oEditor?.editor;
			return ui?.squire?.insertHTML && ui.plain ? ui : null;
		},

		/**
		 * The selected text, or else all the user wrote, as HTML; '' when there is nothing to save.
		 * A forwarded mail has no mark where it starts, so there only a selection counts.
		 */
		read: (ui, view) => {
			const forward = 'forward' === view.aDraftInfo?.[0];
			if ('wysiwyg' !== ui.mode) {
				// nor has a quoted mail in plain text; _prev_txt_sig is the signature core added
				const text = plainSelection(ui.plain)
					|| (view.aDraftInfo ? '' : ui.plain.value.replace(ui._prev_txt_sig || '', ''));
				return 'source' === ui.mode || !text.trim() ? text.trim() : rl.Utils.plainToHtml(text.trim());
			}
			const range = ui.squire.getSelection();
			if (range && !range.collapsed) {
				return trimLines(inner(range.cloneContents()));
			}
			return forward ? '' : trimLines(ownText(ui.squire.getRoot()));
		},

		// at the cursor, or instead of the selected text
		insert: (ui, html) => {
			if ('wysiwyg' === ui.mode) {
				ui.squire.insertHTML(html); // cleans it like pasted text, and can be undone
				ui.squire.focus();
				return;
			}
			const area = ui.plain;
			area.focus();
			area.setRangeText('source' === ui.mode ? html : rl.Utils.htmlToPlain(html).trim(),
				area.selectionStart, area.selectionEnd, 'end');
		},

		// for the list and the "save" form: the first words, without loading anything the HTML names
		summary: html => {
			const tpl = document.createElement('template');
			tpl.innerHTML = html.replace(/<(br|\/div|\/p|\/li|\/td)\b/gi, ' <$1');
			return tpl.content.textContent.replace(/\s+/g, ' ').trim().slice(0, 200);
		}
	};

})(window.rl);
