/**
 * Nextcloud Modern View: read / unread and delete buttons on the message row under the mouse,
 * like Outlook. The flag is already on every row (js/flag.js).
 *
 * They act on that row only and leave the open message open. css/row-actions.css shows them, and
 * hides them while messages are ticked: then the action bar's buttons act on the ticked ones.
 * Core's MailMessageList template is NOT replaced, only patched here while it is still unbound.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		// core's enums (Common/EnumsUser.js, Common/Consts.js) are not exported
		SET_SEEN = 0, UNSET_SEEN = 1, SET_DELETED = 4,
		FOLDER_TRASH = 5,
		NO_FOLDER = '__UNUSE__',

		store = () => rl.app?.messageList,
		button = (action, icon, key) => `<a class="mv-row-act" data-mv-act="${action}"
			data-bind="attr: { title: $root.mvT('${key}') }"><i class="mi mi-${icon}"></i></a>`,
		ROW = '<div class="mv-row-actions">'
			+ button('read', 'mark-email-read', 'MESSAGE_LIST/MENU_SET_SEEN')
			+ button('unread', 'mark-email-unread', 'MESSAGE_LIST/MENU_UNSET_SEEN')
			+ button('delete', 'delete', 'GLOBAL/DELETE')
			+ '</div>';

	document.getElementById('MailMessageList')?.content.querySelectorAll('.messageListItem')
		.forEach(row => row.append(Element.fromHTML(ROW)));

	// a collapsed conversation goes as a whole, as with core's own Delete
	const remove = msg => {
		if (NO_FOLDER === rl.settings.get('TrashFolder')) {
			store().setAction(msg.folder, SET_DELETED, [msg]);
			return;
		}
		const uids = new Set([msg.uid]);
		1 < msg.threadsLen() && msg.threads().forEach(uid => uids.add(uid));
		// the "delete permanently?" question (js/delete-ask.js) opens during this call
		NcModernView.deleteCount = uids.size;
		try {
			rl.app.moveMessagesToFolderType(FOLDER_TRASH, msg.folder, uids);
		} finally {
			NcModernView.deleteCount = 0;
		}
	};

	const ACTIONS = {
		read: msg => store().setAction(msg.folder, SET_SEEN, [msg]),
		unread: msg => store().setAction(msg.folder, UNSET_SEEN, [msg]),
		delete: remove
	};

	const onClick = NcModernView.safe('row action', event => {
		const act = event.target.closest?.('.mv-row-act');
		if (!act) {
			return;
		}
		// core's listeners on the list would open the message (click) or go full screen (double click)
		event.preventDefault();
		event.stopPropagation();
		const msg = 'click' === event.type && ko.dataFor(act.closest('.messageListItem'));
		msg && ACTIONS[act.dataset.mvAct]?.(msg);
	});

	/**
	 * With "show next message" on, core's moveMessages() opens the message after the open one, even
	 * when the open one is not among those that leave. It looks the open message up with indexOf()
	 * on the list, so for that case the answer "past the end" makes it stay where it is.
	 */
	const keepOpenMessage = () => {
		const s = store(), orig = s?.moveMessages;
		if (!orig || orig.mvWrapped) {
			return;
		}
		const otherOpen = NcModernView.safe('keep open message', uids => {
			const open = s.selectedMessage();
			return !!open && !!uids && !uids.has(open.uid);
		}, false);
		s.moveMessages = (from, uids, ...rest) => {
			if (!otherOpen(uids)) {
				return orig.call(s, from, uids, ...rest);
			}
			const own = Object.getOwnPropertyDescriptor(s, 'indexOf');
			s.indexOf = () => s().length;
			try {
				return orig.call(s, from, uids, ...rest);
			} finally {
				own ? Object.defineProperty(s, 'indexOf', own) : delete s.indexOf;
			}
		};
		s.moveMessages.mvWrapped = true;
	};

	NcModernView.onView('MailMessageList', view => {
		view.mvT = (key, values) => rl.i18n(key, values);
		keepOpenMessage();
	});

	// capture: runs before core's listeners on the same element
	NcModernView.onBuild('MailMessageList', (view, dom) =>
		['click', 'dblclick'].forEach(type =>
			dom?.querySelector('.b-content')?.addEventListener(type, onClick, true)));

})(window.rl);
