/**
 * Nextcloud Modern View: favourite folders at the top of the folder panel. Added and removed with
 * the folder menu (js/folder-menu.js), saved with the mail account (favorites.php).
 *
 * Saved by full name. A folder that is renamed or moved keeps its place: core keeps using the same
 * folder object and gives it the new name, so each favourite remembers its object. One that can't
 * be found (deleted, or a shared folder that is away) is not shown but stays saved.
 */
(rl => {
	if (!rl) {
		return;
	}

	// [{ name, folder }]
	const items = ko.observableArray();
	let loaded = false;

	const load = () => {
		if (!loaded) {
			loaded = true;
			const saved = rl.pluginSettingsGet('nextcloud-modern-view', 'favorites');
			items(Array.isArray(saved) ? saved.map(name => ({ name, folder: null })) : []);
		}
	};

	const save = () => rl.pluginRemoteRequest(
		NcModernView.safe('save favourites', error => error && alert(NcModernView.t('FAVORITES_NOT_SAVED'))),
		'NcmvFavorites',
		{ folders: JSON.stringify(items().map(item => item.name)) }
	);

	const flat = list => (list || []).flatMap(folder => [folder, ...flat(folder.subFolders?.())]);

	// Runs again when folders are added, removed or moved. Core changes fullName just before that.
	const shown = () => {
		const folders = flat(rl.app.folderList?.());
		let renamed = false;
		const found = items().map(item => {
			const folder = folders.includes(item.folder)
				? item.folder
				: folders.find(entry => entry.fullName === item.name);
			if (folder) {
				item.folder = folder;
				renamed = renamed || item.name !== folder.fullName;
				item.name = folder.fullName;
			}
			return folder;
		}).filter(folder => folder?.selectable());
		renamed && setTimeout(save);
		return found;
	};

	NcModernView.favorites = {
		has: folder => items().some(item => item.name === folder.fullName),
		toggle: folder => {
			NcModernView.favorites.has(folder)
				? items(items().filter(item => item.name !== folder.fullName))
				: items.push({ name: folder.fullName, folder });
			save();
		}
	};

	NcModernView.onView('MailFolderList', view => {
		load();
		view.mvFavorites = NcModernView.computed('favourites', shown, []);
	});

})(window.rl);
