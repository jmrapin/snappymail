/**
 * Nextcloud Modern View: the folder panel, like Outlook on the web: sections that open and close,
 * outline icons and one row per folder (templates/MailFolderList.html, MailFolderListItem.html,
 * css/sidebar.css). Opening a folder, folding a branch, dropping messages and the keys are core's
 * own (View/User/MailBox/FolderList.js); it finds its folder with ko.dataFor on "a.selectable".
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		CLOSED_KEY = 'mvSideClosed',
		// core's FolderType: Inbox, Sent, Drafts, Spam, Trash, Archive
		TYPE_ICON = { 1: 'inbox', 2: 'send', 3: 'draft', 4: 'report', 5: 'delete', 6: 'archive' },
		closed = new Set((localStorage.getItem(CLOSED_KEY) || '').split(' ').filter(Boolean));

	const section = name => {
		const open = ko.observable(!closed.has(name));
		return {
			open,
			expanded: ko.computed(() => open() ? 'true' : 'false'),
			icon: ko.computed(() => open() ? 'mi-keyboard-arrow-down' : 'mi-chevron-right'),
			toggle: () => {
				open(!open());
				open() ? closed.delete(name) : closed.add(name);
				localStorage.setItem(CLOSED_KEY, [...closed].join(' '));
				return false;
			}
		};
	};

	NcModernView.onView('MailFolderList', view => {
		view.mvT = (key, values) => rl.i18n(key, values);
		view.mvSections = {
			favorites: section('favorites'),
			folders: section('folders'),
			tags: section('tags')
		};
		view.mvIcon = folder => 'mi mi-' + (TYPE_ICON[folder.type()] || 'folder');
		// "e-collapsed-sign" is what core's click handler looks for
		view.mvFoldIcon = folder => 'mv-side-sign ' + (folder.hasVisibleSubfolders()
			? 'e-collapsed-sign mi mi-' + (folder.collapsed() ? 'chevron-right' : 'keyboard-arrow-down')
			: '');
		view.mvToggleUnseen = () => {
			view.filterUnseen(!view.filterUnseen());
			return false;
		};
		view.mvCreateFolder = () => {
			view.createFolder();
			return false;
		};
	});

})(window.rl);
