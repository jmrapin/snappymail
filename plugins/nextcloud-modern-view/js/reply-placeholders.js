/**
 * Nextcloud Modern View: placeholders in saved replies (js/saved-replies.js), such as
 * "Hi {first name}," — filled in when a reply is inserted, from the compose window as it is then.
 *
 * The recipient is the first address in To (core's compose view: to(), a "Name <email>, …"
 * string); the sender is the chosen identity (currentIdentity(): an EmailModel, plain name and
 * email). A placeholder without a value (no recipient yet, an address without a name) is left as
 * it is, so the user sees it before sending. The names are the same in every language.
 */
(rl => {
	if (!rl) {
		return;
	}

	const FIELDS = ['first name', 'name', 'email', 'my name', 'my email', 'date'],
		PATTERN = /\{(first name|name|email|my name|my email|date)\}/gi,
		esc = NcModernView.esc;

	// "A, B" <a@b>, c@d → its first address; commas inside quotes don't split
	const firstAddress = list => {
		const first = (String(list || '').match(/^(?:[^,"]|"[^"]*")*/) || [''])[0].trim(),
			parts = first.match(/^"?(.*?)"?\s*<([^>]*)>$/);
		return parts ? { name: parts[1].trim(), email: parts[2].trim() } : { name: '', email: first };
	};

	// "Arthur Dupont" → Arthur; "Dupont, Arthur" → Arthur
	const firstName = name => (name.includes(',') ? name.split(',')[1] : name).trim().split(/\s+/)[0] || '';

	const values = view => {
		const to = firstAddress(view.to?.()), me = view.currentIdentity?.() || {};
		return {
			'first name': firstName(to.name),
			'name': to.name,
			'email': to.email.includes('@') ? to.email : '',
			'my name': me.name || '',
			'my email': me.email || '',
			'date': new Intl.DateTimeFormat(document.documentElement.lang || undefined,
				{ day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())
		};
	};

	NcModernView.replyFields = {
		// the reply's HTML with every placeholder that has a value filled in
		fill: NcModernView.safe('reply placeholders', (html, view) => {
			const known = values(view);
			return html.replace(PATTERN, (token, field) => {
				const value = known[field.toLowerCase()];
				return value ? esc(value) : token;
			});
		}, html => html),

		// the row of placeholders at the bottom of the menu; a click puts one in the text
		bar: (label, pick) => {
			const row = Element.fromHTML('<div class="mv-reply-fields"><span></span></div>');
			row.firstChild.textContent = label;
			FIELDS.forEach(field => {
				const a = Element.fromHTML('<a href="#" class="mv-reply-field"></a>');
				a.textContent = `{${field}}`;
				a.addEventListener('mousedown', e => e.preventDefault());
				a.addEventListener('click', e => {
					e.preventDefault();
					pick(a.textContent);
				});
				row.append(a);
			});
			return row;
		}
	};

})(window.rl);
