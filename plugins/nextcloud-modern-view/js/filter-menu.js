/**
 * Nextcloud Modern View: the filter button next to the search box, and the line over the list that
 * says what is shown (js/quick-filters.js does the filtering).
 *
 * Core's MailMessageList template is patched before it is bound, as in js/messagelist-toolbar.js,
 * which puts Sort behind this button. Advanced search is at the bottom of the menu: its own button
 * next to the search box is gone (js/search-bar.js).
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		quick = NcModernView.quickFilters,
		LABELS = {
			unseen: ['mark-email-unread', () => t('FILTER_UNREAD')],
			flagged: ['flag', () => rl.i18n('SEARCH/FLAGGED')],
			attachment: ['attach-file', () => t('FILTER_ATTACHMENTS')]
		},
		label = name => LABELS[name][1](),
		template = document.getElementById('MailMessageList')?.content,
		row = template?.querySelector('.second-toolbar'),
		desc = template?.querySelector('.listSearchDesc');

	if (!row || !desc) {
		return;
	}

	row.append(Element.fromHTML(`<div class="btn-group mv-search-sort mv-qf"
		data-bind="registerBootstrapDropdown: true">
		<a id="mv-qf-toggle" class="mv-btn dropdown-toggle" href="#" tabindex="-1"
			data-bind="css: { 'mv-on': mvFilterOn }, attr: { title: mvFilterTitle }"><i class="mi mi-filter-list"></i></a>
		<menu class="dropdown-menu mv-menu" role="menu" aria-labelledby="mv-qf-toggle">
			<!-- ko foreach: mvFilters -->
			<li role="presentation"><a href="#" tabindex="-1" data-bind="click: toggle">
				<i class="mi" data-bind="css: box"></i><i class="mi" data-bind="css: icon"></i>
				<span data-bind="text: label"></span>
			</a></li>
			<!-- /ko -->
			<li class="dividerbar" role="presentation" data-bind="css: { disabled: mvFilterOff }">
				<a href="#" tabindex="-1" data-bind="click: mvFilterClear"><i class="mi mi-close"></i>
					<span data-bind="text: mvFilterClearText"></span></a>
			</li>
			<li role="presentation"><a href="#" tabindex="-1" data-bind="click: advancedSearchClick">
				<i class="mi mi-search"></i><span data-i18n="SEARCH/TITLE_ADV"></span></a></li>
		</menu>
	</div>`));

	// core's line, which would show the raw search ("unseen"). Moved above the scrolling part and
	// styled like the automatic replies line (css/filter-menu.css), which goes above it.
	desc.setAttribute('data-bind', 'visible: messageListSearchDesc()');
	desc.closest('.messageList')?.querySelector(':scope > .b-content')?.before(desc);
	desc.append(Element.fromHTML('<i class="mi mi-search"></i>'),
		Element.fromHTML('<span data-bind="text: mvSearchDesc"></span>'),
		Element.fromHTML(
			'<a href="#" data-bind="visible: mvFilterOn, click: mvFilterClear, text: mvFilterClearText"></a>'));

	const describe = search => {
		const { text, filters } = quick.split(search);
		return [text && rl.i18n('MESSAGE_LIST/SEARCH_RESULT_FOR', { SEARCH: text }), filters.map(label).join(', ')]
			.filter(Boolean).join(' · ');
	};

	NcModernView.onView('MailMessageList', view => {
		const on = name => quick.active().filters.includes(name);
		view.mvFilterOn = NcModernView.computed('filter on', () => quick.active().filters.length > 0, false);
		view.mvFilterOff = NcModernView.computed('filter off', () => !view.mvFilterOn(), true);
		view.mvFilterTitle = NcModernView.computed('filter title', () =>
			[t('FILTER'), quick.active().filters.map(label).join(', ')].filter(Boolean).join(': '), '');
		view.mvFilterClearText = NcModernView.computed('filter clear', () => t('FILTER_CLEAR'), '');
		view.mvFilters = NcModernView.computed('filter menu', () => quick.names.map(name => ({
			label: label(name),
			icon: 'mi-' + LABELS[name][0],
			box: on(name) ? 'mi-check-box' : 'mi-check-box-outline-blank',
			toggle: NcModernView.safe('filter toggle', () => (quick.toggle(name), false), false)
		})), []);
		view.mvFilterClear = NcModernView.safe('filter clear', () => (view.mvFilterOn() && quick.clear(), false), false);
		// as core: the search of the messages on screen, not the one being loaded
		view.mvSearchDesc = NcModernView.computed('search line', () => describe(rl.app.messageList().search), '');
	});

})(window.rl);
