/**
 * Nextcloud Modern View: the windows to rename or move a folder and to make a new one
 * (templates/PopupsFolder.html, PopupsFolderCreate.html; css/folder-window.css).
 *
 * Core does the work (submitForm). Added here, because core doesn't:
 *  - the folder itself and its subfolders can't be chosen as its new place;
 *  - a name the server would refuse or misread is told before saving;
 *  - Cancel undoes the options: core binds them to the folder itself, so they change at once;
 *  - a refusal by the server is shown: core only writes it on the Settings → Folders page.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		OPTIONS = ['isSubscribed', 'checkable', 'kolabType'],
		INDENT = '\u00A0\u00A0\u00A0\u00A0',
		t = (key, values) => NcModernView.t(key, values),
		safe = NcModernView.safe,
		find = NcModernView.findFolder,
		inside = (name, folder) => !!folder
			&& (name === folder.fullName || name.startsWith(folder.fullName + folder.delimiter));

	// "Work / Projects", with the names the folder panel shows
	const path = folder => {
		const names = [];
		for (let item = folder; item; item = item.parentName ? find(item.parentName) : null) {
			names.unshift(item.localName());
		}
		return names.join(' / ');
	};

	// core's list in our words: "Top level" for its blank line, and no folder inside itself
	const parents = (view, folder) => view.parentFolderSelectList().map(item => {
		const target = item.id && find(item.id);
		return {
			...item,
			name: target ? INDENT.repeat(target.deep) + target.localName() : item.id ? item.name : t('FOLDER_TOP'),
			disabled: item.disabled || !!item.id && inside(item.id, folder)
		};
	});

	const problem = (view, folder) => {
		const name = view.name().trim(), parent = find(view.parentFolder()),
			delimiter = (parent || folder || rl.app.folderList()[0])?.delimiter || '/',
			siblings = parent ? parent.subFolders() : rl.app.folderList();
		if (!name) {
			return '';
		}
		if (name.includes(delimiter)) {
			return t('FOLDER_BAD_CHARACTER', { CHAR: delimiter });
		}
		return siblings.some(item => item !== folder && item.name() === name)
			? t('FOLDER_EXISTS', { FOLDER: name }) : '';
	};

	const newPath = view => {
		const parent = find(view.parentFolder());
		return (parent ? path(parent) + ' / ' : '') + view.name().trim();
	};

	const changed = (view, folder) => view.name().trim() !== folder.name()
		|| (view.parentFolder() || '') !== (folder.parentName || '');

	// runs core's submitForm and tells when the server refuses the request it makes
	const submit = (view, form, message) => {
		const remote = rl.app.Remote, post = remote.post;
		remote.post = function(...args) {
			const answer = post.apply(this, args);
			answer.catch(error => NcModernView.toast().show(message + (error?.message ? ` (${error.message})` : ''), 10000));
			return answer;
		};
		try {
			view.submitForm(form);
		} finally {
			delete remote.post; // core's own is on the prototype
			remote.post === post || (remote.post = post);
		}
	};

	const common = (view, getFolder) => {
		const computed = (name, fn, fallback) => view[name] = NcModernView.computed('folder window ' + name, fn, fallback);
		view.mvT = key => rl.i18n(key);
		computed('mvParents', () => parents(view, getFolder()), []);
		computed('mvProblem', () => problem(view, getFolder()), '');
		return computed;
	};

	const resultText = (view, folder) => {
		if (!changed(view, folder) || !view.name().trim() || view.mvProblem()) {
			return '';
		}
		const n = folder.subFolders().length;
		return t('FOLDER_RESULT', { PATH: newPath(view) })
			+ (n ? '\n' + (1 === n ? t('FOLDER_WITH_SUB') : t('FOLDER_WITH_SUBS', { N: n })) : '');
	};

	const contents = folder => {
		const parts = [t('FOLDER_MESSAGES', { N: folder.totalEmails().toLocaleString() })],
			unread = folder.unreadEmails();
		unread && parts.push(t('FOLDER_UNREAD', { N: unread.toLocaleString() }));
		folder.size && parts.push(folder.friendlySize());
		return parts.join(' · ');
	};

	// keeps the options as they were, to put them back when the window closes without Save
	const restoreOptions = view => {
		let folder, before;
		view.folder.subscribe(safe('folder options', value => {
			folder = value;
			before = value && OPTIONS.map(key => value[key]());
		}));
		view.modalVisible.subscribe(safe('folder options back', visible => {
			visible || !before || OPTIONS.forEach((key, i) => folder[key](before[i]));
			visible || (before = null);
		}));
		return () => before = null;
	};

	NcModernView.onView('PopupsFolder', view => {
		const computed = common(view, () => view.folder()), keepOptions = restoreOptions(view),
			name = () => view.folder()?.localName() || '';
		computed('mvTitle', () => t(view.mayRename() ? 'FOLDER_EDIT_TITLE' : 'FOLDER_TITLE', { FOLDER: name() }), '');
		computed('mvFixed', () => view.mayRename() ? '' : t('FOLDER_FIXED'), '');
		computed('mvResult', () => view.folder() ? resultText(view, view.folder()) : '', '');
		computed('mvContents', () => view.folder() ? contents(view.folder()) : '', '');
		computed('mvCanSave', () => !view.mayRename() || !!view.name().trim() && !view.mvProblem(), true);
		view.mvAddPerson = () => view.createACL();
		view.mvSave = safe('folder save', form => {
			if (view.mvCanSave()) {
				keepOptions();
				submit(view, form, t('FOLDER_NOT_RENAMED', { FOLDER: name() }));
			}
		});
	});

	// the whole name selected once, so typing replaces it
	NcModernView.onBuild('PopupsFolder', (view, dom) => {
		let fresh = true;
		view.modalVisible.subscribe(visible => visible || (fresh = true));
		dom.addEventListener('focusin', e => {
			if (fresh && 'folder' === e.target.name) {
				fresh = false;
				e.target.select();
			}
		});
	});

	NcModernView.onView('PopupsFolderCreate', view => {
		const computed = common(view, () => null);
		computed('mvResult', () => view.name().trim() && view.parentFolder() && !view.mvProblem()
			? t('FOLDER_RESULT', { PATH: newPath(view) }) : '', '');
		computed('mvCanSave', () => !!view.name().trim() && !view.mvProblem(), false);
		view.mvSave = safe('folder create', form => {
			view.mvCanSave() && submit(view, form, t('FOLDER_NOT_CREATED', { FOLDER: view.name().trim() }));
		});
	});

})(window.rl);
