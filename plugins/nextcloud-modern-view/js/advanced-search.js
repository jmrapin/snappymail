/**
 * Nextcloud Modern View: the Advanced search window (templates/PopupsAdvancedSearch.html,
 * css/advanced-search.css). Core's view (View/Popup/AdvancedSearch.js) keeps the fields and builds
 * the search; this adds what the new layout shows: "Any" for the empty choices, the "show only"
 * buttons for core's unseen / starred / hasAttachment, and Clear all.
 */
(rl => {
	if (!rl) {
		return;
	}

	const t = key => NcModernView.t(key);

	// the values core's view starts with (its constructor)
	const EMPTY = { from: '', to: '', subject: '', text: '', keyword: '', repliedValue: -1,
		selectedDateValue: 0, selectedTreeValue: '', hasAttachment: false, starred: false, unseen: false };

	const chip = (on, icon, label) => ({
		on,
		icon: 'mi-' + icon,
		label,
		checked: NcModernView.computed('search chip ' + icon, () => on() ? 'true' : 'false', 'false'),
		toggle: NcModernView.safe('search chip', () => (on(!on()), false), false)
	});

	// core names the empty choice '', which reads as a missing option
	const withAny = (options, key) =>
		options.map(option => '' === option[key] ? { ...option, [key]: t('AS_ANY') } : option);

	NcModernView.onView('PopupsAdvancedSearch', view => {
		view.mvT = key => rl.i18n(key);
		view.mvRepliedOptions = NcModernView.computed('search replied', () => withAny(view.repliedOptions(), 'name'), []);
		view.mvKeywords = NcModernView.computed('search tags', () => withAny(view.keywords(), 'label'), []);
		view.mvChips = [
			chip(view.unseen, 'mark-email-unread', t('FILTER_UNREAD')),
			chip(view.starred, 'flag', rl.i18n('SEARCH/FLAGGED')),
			chip(view.hasAttachment, 'attach-file', t('FILTER_ATTACHMENTS'))
		];
		view.mvClear = NcModernView.safe('search clear', () => {
			Object.entries(EMPTY).forEach(([name, value]) => view[name]?.(value));
			return false;
		}, false);
	});

})(window.rl);
