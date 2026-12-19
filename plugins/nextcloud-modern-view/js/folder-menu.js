/**
 * Nextcloud Modern View: the folder menu: right click on a folder, or its "…" button. Rename and
 * new folder open core's own windows (PopupsFolder, PopupsFolderCreate); "mark all as read" and
 * "empty" are the requests core's ☰ menu sends for the open folder. Styles: css/folder-menu.css.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		SPAM = 4,
		TRASH = 5,
		t = (key, values) => NcModernView.t(key, values),
		esc = NcModernView.esc,
		request = (...args) => rl.app.Remote.request(...args),
		failed = () => alert(rl.i18n('NOTIFICATIONS/MailServerError'));

	let menu, row, panel, messageView, createView;

	const isOpen = folder => rl.app.messageList().folder === folder.fullName;

	const markRead = folder => request('MessageSetSeenToAll', NcModernView.safe('folder read', error => {
		if (error) {
			failed();
			return;
		}
		folder.unreadEmails(0);
		isOpen(folder) && rl.app.messageList.forEach(msg =>
			msg.flags().includes('\\seen') || msg.flags.push('\\seen'));
	}), { folder: folder.fullName, setAction: 1, threadUids: '' });

	const clear = folder => request('FolderClear', NcModernView.safe('folder empty', error => {
		if (error) {
			failed();
			return;
		}
		folder.totalEmails(0);
		folder.unreadEmails(0);
		folder.etag = '';
		if (isOpen(folder)) {
			messageView?.message(null);
			rl.app.messageList.reload(true, true);
		}
	}), { folder: folder.fullName }, 120000);

	const askClear = folder => {
		const n = folder.totalEmails();
		// core binds the question with html:
		rl.app.ask.showModal([
			`<div class="mv-ask-title">${esc(t('FOLDER_EMPTY_ASK', { FOLDER: folder.localName() }))}</div>`
			+ `<div class="mv-ask-text">${esc(1 < n
				? t('FOLDER_EMPTY_N', { N: n.toLocaleString() }) : t('FOLDER_EMPTY_ALL'))}</div>`,
			() => clear(folder), null, true, 0, 'GLOBAL/DELETE'
		]);
	};

	const newSubfolder = folder => {
		panel.createFolder();
		createView?.parentFolder(folder.fullName);
	};

	const actions = folder => [
		folder.selectable() && {
			icon: NcModernView.favorites.has(folder) ? 'star-fill' : 'star',
			text: t(NcModernView.favorites.has(folder) ? 'FAVORITE_REMOVE' : 'FAVORITE_ADD'),
			run: () => NcModernView.favorites.toggle(folder)
		},
		folder.selectable() && 0 < folder.unreadEmails() && {
			icon: 'mark-email-read', text: rl.i18n('MESSAGE_LIST/MENU_SET_ALL_SEEN'), run: () => markRead(folder)
		},
		folder.subFolders.allow && {
			icon: 'create-new-folder', text: t('FOLDER_NEW_SUB'), run: () => newSubfolder(folder)
		},
		// the same condition as in core's window
		!folder.type() && folder.exists && folder.selectable() && {
			icon: 'edit', text: t('FOLDER_RENAME'), run: () => folder.edit()
		},
		[SPAM, TRASH].includes(folder.type()) && {
			icon: 'delete-forever', text: t('FOLDER_EMPTY'), danger: true, run: () => askClear(folder)
		}
	].filter(Boolean);

	const close = () => {
		menu?.remove();
		menu = null;
		row?.classList.remove('mv-menu-open');
		row = null;
	};

	const onKey = e => {
		const items = [...menu.children], i = items.indexOf(document.activeElement),
			step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
		if (step) {
			items[(i + step + items.length) % items.length].focus();
		} else if ('Escape' === e.key || 'Tab' === e.key) {
			close();
		} else if ('Enter' === e.key || ' ' === e.key) {
			return; // the button's own click
		}
		e.preventDefault();
		e.stopPropagation(); // not for SnappyMail's shortcuts
	};

	const button = action => {
		const btn = Element.fromHTML('<button type="button" role="menuitem"><i></i><span></span></button>');
		btn.firstChild.className = 'mi mi-' + action.icon;
		btn.lastChild.textContent = action.text;
		action.danger && btn.classList.add('mv-danger');
		btn.addEventListener('click', NcModernView.safe('folder menu', () => {
			close();
			action.run();
		}));
		return btn;
	};

	const open = (link, x, y) => {
		const folder = ko.dataFor(link), list = folder?.fullName ? actions(folder) : [];
		close();
		if (!list.length) {
			return false;
		}
		row = link;
		row.classList.add('mv-menu-open');
		menu = Element.fromHTML('<div class="mv-folder-menu" role="menu"></div>');
		menu.append(...list.map(button));
		menu.addEventListener('keydown', onKey);
		document.getElementById('rl-app').append(menu);
		menu.style.left = Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8)) + 'px';
		menu.style.top = Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8)) + 'px';
		menu.firstChild.focus();
		return true;
	};

	const onContext = NcModernView.safe('folder right click', e => {
		const link = e.target.closest('.mv-side li a');
		if (link) {
			const box = link.getBoundingClientRect(),
				byKey = !e.clientX && !e.clientY;
			open(link, byKey ? box.left + 24 : e.clientX, byKey ? box.bottom : e.clientY) && e.preventDefault();
		}
	});
	// before core's own click handler on the panel, which would open the folder
	const onMore = NcModernView.safe('folder more', e => {
		const more = e.target.closest('.mv-side-more');
		if (more) {
			e.preventDefault();
			e.stopImmediatePropagation();
			const box = more.getBoundingClientRect();
			open(more.closest('a'), box.left, box.bottom + 2);
		}
	});

	NcModernView.onView('PopupsFolderCreate', view => createView = view);
	NcModernView.onView('MailMessageView', view => messageView = view);
	NcModernView.onBuild('MailFolderList', (view, dom) => {
		panel = view;
		dom.addEventListener('contextmenu', onContext);
		dom.addEventListener('click', onMore, true);
		document.addEventListener('mousedown', e => menu && !menu.contains(e.target) && close());
		addEventListener('resize', close);
		dom.addEventListener('scroll', close, true);
	});

})(window.rl);
