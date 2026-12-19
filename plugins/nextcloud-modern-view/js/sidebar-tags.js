/**
 * Nextcloud Modern View: the Tags section of the folder panel. A click shows the messages with that
 * tag in the open folder (core's search "keyword=…"), a second click shows all again. Quick
 * filters (js/quick-filters.js) stay on. The same tags
 * as in the Tags menu, so "Show in menu" in Settings → Tags counts here too.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		search = () => NcModernView.quickFilters.active().text,
		findSelected = list => {
			for (const folder of list || []) {
				const found = folder.selected() ? folder : findSelected(folder.subFolders?.());
				if (found) {
					return found;
				}
			}
			return null;
		};

	const row = (folder, tag) => {
		const query = 'keyword=' + tag.value,
			active = search().toLowerCase() === query.toLowerCase();
		return {
			label: tag.label,
			color: tag.color,
			active,
			title: NcModernView.t(active ? 'SIDE_TAG_ALL' : 'SIDE_TAG_FILTER',
				{ TAG: tag.label, FOLDER: folder.localName() }),
			filter: NcModernView.safe('tag filter', () => {
				const quick = NcModernView.quickFilters, next = quick.join(active ? '' : query, quick.active().filters);
				// the address core's mailBox() makes; its router does the rest
				window.hasher.setHash('#/mailbox/' + folder.fullNameHash + (next ? '/' + encodeURI(next) : ''));
				return false;
			}, false)
		};
	};

	NcModernView.onView('MailFolderList', view => {
		view.mvSideTags = NcModernView.computed('side tags', () => {
			const folder = findSelected(rl.app.folderList());
			return folder ? NcModernView.menuTags(
				folder.optionalTags().map(value => ({ value })),
				tag => search().toLowerCase() === 'keyword=' + tag.value.toLowerCase()
			).map(tag => row(folder, tag)) : [];
		}, []);
	});

})(window.rl);
