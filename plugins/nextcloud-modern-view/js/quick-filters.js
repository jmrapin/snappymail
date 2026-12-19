/**
 * Nextcloud Modern View: quick filters for the message list: unread, flagged, with attachments.
 *
 * A filter is part of core's search ("unseen", "from=anna&flagged"), so paging, reload, the Back
 * button and "select all in this folder" work as for any search. Core can't combine one with a
 * plain text search, so that text travels as "mvtext=…" (quick-filter.php). The search box shows
 * the search without the filters. The menu and the line over the list: js/filter-menu.js.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		FILTERS = ['unseen', 'flagged', 'attachment'],
		TEXT_KEY = 'mvtext=',
		// the keys core's server knows (SearchCriterias.php parseQueryString); anything else is text
		QUERY = new RegExp('(^|&)((e?mail|from|to|subject|text|body|keyword|header|in|size|bigger|smaller|larger'
			+ '|minsize|maxsize|date|since|before|on|senton|sentsince|sentbefore|older|younger)=.'
			+ '|(seen|(un)?answered|unflagged|(un)?deleted)(&|=|$))', 'i'),
		// "from:anna is:unseen": core's other notation, which it can't combine either
		PREFIX = /^\w+:/,
		store = () => rl.app.messageList;

	// base64url, so nothing in the text can clash with the address or the search notation
	const encode = text => btoa(String.fromCharCode(...new TextEncoder().encode(text)))
			.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
		decode = text => new TextDecoder().decode(
			Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

	// "from=anna&unseen" → { text: 'from=anna', filters: ['unseen'] }
	const split = search => {
		const parts = String(search || '').split('&'),
			filters = FILTERS.filter(name => parts.includes(name)),
			rest = parts.filter(part => !FILTERS.includes(part)),
			packed = rest.find(part => part.startsWith(TEXT_KEY));
		return {
			text: packed ? NcModernView.safe('filter text', decode, '')(packed.slice(TEXT_KEY.length)) : rest.join('&'),
			filters
		};
	};

	const join = (text, filters) => {
		text = text.trim();
		if (!text || !filters.length) {
			return text || filters.join('&');
		}
		return [!PREFIX.test(text) && QUERY.test(text) ? text : TEXT_KEY + encode(text), ...filters].join('&');
	};

	// not a computed: core's store doesn't exist yet. Computeds that call it follow the search
	const active = () => split(store().listSearch());

	NcModernView.quickFilters = {
		names: FILTERS,
		split,
		join,
		active,
		toggle: name => {
			const { text, filters } = active();
			store().mainSearch(join(text, filters.includes(name)
				? filters.filter(other => other !== name)
				: [...filters, name]));
		},
		clear: () => store().mainSearch(active().text)
	};

	// The search box: without the filters, which stay on when another text is searched.
	// Core's computed only remembers what is typed, until Enter; it is also told when the search
	// changes otherwise, or Enter in an untouched box would bring an older search back.
	NcModernView.onView('MailMessageList', view => {
		const box = view.inputSearch;
		view.inputSearch = ko.computed({
			read: () => active().text,
			write: value => box(split(value).filters.length ? value : join(value, active().filters))
		});
		store().listSearch.subscribe(search => box(search));
	});

})(window.rl);
