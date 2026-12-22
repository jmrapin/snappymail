/**
 * Nextcloud Modern View: what the "What's new" and "User guide" window (js/guide.js) shows.
 *
 * Data only; every text is in langs/en.json: GUIDE_<TOPIC> (title), GUIDE_<TOPIC>_HOW (steps, one
 * per line) and GUIDE_NEW_<NEWS> (one line in What's new). With a deploy that brings something users
 * should know, add a release at the top: its date is what "seen" is measured by, so users who
 * haven't opened the window since see it once at their next visit. Topics with "needs" are left
 * out when that plugin is off (its settings only reach the browser when it is enabled).
 */
(rl => {
	if (!rl) {
		return;
	}

	NcModernView.guideContent = {
		// User guide, in this order
		topics: [
			{ key: 'LIST', icon: 'inbox' },
			{ key: 'READING', icon: 'article' },
			{ key: 'ACTIONS', icon: 'drive-file-move' },
			{ key: 'UNDO', icon: 'undo' },
			{ key: 'FOLDERS', icon: 'folder' },
			{ key: 'TAGS', icon: 'label' },
			{ key: 'COMPOSE', icon: 'edit' },
			{ key: 'REPLIES', icon: 'quickreply' },
			{ key: 'LATER', icon: 'schedule', needs: ['send-later', 'server_sends'] },
			{ key: 'AWAY', icon: 'reply' },
			{ key: 'RULES', icon: 'filter-list' }
		],

		// What's new, newest first: [topic or '', GUIDE_NEW_ key]. A second release on one day is
		// "YYYY-MM-DD.2": it sorts after the first, and the window shows the day.
		releases: [
			{ date: '2026-12-22.2', items: [
				['AWAY', 'AWAY'],
				['RULES', 'RULES'],
				['LIST', 'GROUPS'],
				['LIST', 'SEARCH']
			] },
			{ date: '2026-12-22', items: [
				['REPLIES', 'PLACEHOLDERS'],
				['', 'GUIDE'],
				['COMPOSE', 'EDITOR_MORE'],
				['LATER', 'LATER_ZONE']
			] },
			{ date: '2026-12-20', items: [
				['LIST', 'LIST'],
				['READING', 'READING'],
				['ACTIONS', 'ACTIONS'],
				['UNDO', 'UNDO'],
				['FOLDERS', 'FOLDERS'],
				['TAGS', 'TAGS'],
				['COMPOSE', 'COMPOSE'],
				['REPLIES', 'REPLIES'],
				['LATER', 'LATER']
			] }
		]
	};

})(window.rl);
