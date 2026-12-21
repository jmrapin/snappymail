/**
 * Nextcloud Modern View: "Saved replies" in the compose window, like Outlook's Quick Parts.
 *
 * A toolbar button opens a menu: search, the saved texts (a click inserts one at the cursor, the bin
 * deletes it after a question in the row) and "Save as a reply", which keeps the selected text or all
 * the user wrote under a name. The same name again replaces the text; that is how one is changed.
 * Placeholders such as {first name} are filled in on insert, and offered under the list:
 * js/reply-placeholders.js.
 * Text in and out of the editor: js/saved-replies-text.js. Stored on the server: saved-replies.php.
 * The button goes into the toolbar js/compose.js made, so this file loads after it. The menu's look
 * is the Move menu's (css/move-menu.css) plus css/saved-replies.css.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		MAX_BYTES = 100000, // as in saved-replies.php
		t = (key, values) => NcModernView.t(key, values),
		safe = NcModernView.safe,
		text = NcModernView.replyText,
		fields = NcModernView.replyFields,
		el = html => Element.fromHTML(html),
		same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

	let replies = [], loaded = false, failed = false,
		menu, search, list, form, button, view,
		asking = '', // name of the reply whose row asks "Delete?"
		draft = ''; // the HTML the form is about to save

	const close = () => menu?.classList.remove('show');
	const isOpen = () => !!menu?.classList.contains('show');

	const request = (action, params, done) => rl.pluginRemoteRequest(
		safe('saved replies answer', (error, data) => {
			const result = error ? null : data?.Result;
			if (Array.isArray(result)) {
				replies = result.sort((a, b) => a.name.localeCompare(b.name));
				loaded = true;
			}
			done(Array.isArray(result));
		}), action, params);

	const note = message => {
		const div = el('<div class="mv-move-none"></div>');
		div.textContent = message;
		return div;
	};

	const insert = reply => {
		const ui = text.editor(view);
		close();
		ui && text.insert(ui, fields.fill(reply.html, view));
	};

	// a placeholder goes into the text as it is, to be saved with it
	const insertField = token => {
		const ui = text.editor(view);
		close();
		ui && text.insert(ui, NcModernView.esc(token));
	};

	const remove = reply => request('NcmvReplyDelete', { name: reply.name }, ok => {
		asking = '';
		render();
		ok || list.prepend(note(t('REPLY_NOT_DELETED')));
	});

	const askRow = reply => {
		const row = el(`<div class="mv-reply-ask"><span></span>
			<button type="button"></button><button type="button" class="mv-reply-yes"></button></div>`),
			[label, no, yes] = row.children;
		label.textContent = t('REPLY_DELETE_ASK', { NAME: reply.name });
		yes.textContent = rl.i18n('GLOBAL/DELETE');
		no.textContent = rl.i18n('GLOBAL/CANCEL');
		yes.addEventListener('click', () => remove(reply));
		no.addEventListener('click', () => {
			asking = '';
			render();
		});
		return row;
	};

	const replyRow = reply => {
		if (asking === reply.name) {
			return askRow(reply);
		}
		const row = el(`<a href="#" class="mv-move-item mv-saved-reply"><span><b></b><small></small></span>
			<b class="mv-move-act"><i class="mi mi-delete"></i></b></a>`),
			bin = row.querySelector('.mv-move-act');
		row.querySelector('span b').textContent = reply.name;
		row.querySelector('small').textContent = row.title = text.summary(reply.html);
		bin.title = rl.i18n('GLOBAL/DELETE');
		row.addEventListener('click', e => {
			e.preventDefault();
			if (bin.contains(e.target)) {
				asking = reply.name;
				render();
			} else {
				insert(reply);
			}
		});
		return row;
	};

	const render = () => {
		const query = search.value.trim().toLowerCase(),
			found = replies.filter(reply =>
				(reply.name + ' ' + text.summary(reply.html)).toLowerCase().includes(query));
		search.parentNode.hidden = !replies.length;
		list.replaceChildren(...(found.length ? found.map(replyRow) : [note(t(
			failed ? 'REPLIES_FAILED' : !loaded ? 'REPLIES_LOADING' : replies.length ? 'REPLY_NONE_FOUND' : 'REPLIES_EMPTY'
		))]));
	};

	// the menu shows either the list or the form
	const showForm = on => {
		menu.classList.toggle('mv-reply-saving', on);
		(on ? form.name : replies.length ? search : menu).focus();
	};

	const formState = message => {
		const exists = replies.some(reply => same(reply.name, form.name.value));
		form.querySelector('.mv-reply-hint').textContent = message || (exists ? t('REPLY_REPLACES') : '');
		form.querySelector('[type="submit"]').textContent = exists ? t('REPLY_REPLACE') : rl.i18n('GLOBAL/SAVE');
	};

	const startSaving = safe('saved replies form', () => {
		const ui = text.editor(view);
		draft = ui ? text.read(ui, view) : '';
		const problem = !draft ? 'REPLY_NO_TEXT'
			: MAX_BYTES < new Blob([draft]).size ? 'REPLY_TOO_BIG' : '';
		if (problem) {
			render();
			list.prepend(note(t(problem)));
			return;
		}
		form.name.value = '';
		form.querySelector('.mv-reply-text').textContent = text.summary(draft);
		formState();
		showForm(true);
	});

	const submit = e => {
		e.preventDefault();
		const name = form.name.value.trim(), save = form.querySelector('[type="submit"]');
		if (!name || save.disabled) {
			return;
		}
		save.disabled = true;
		request('NcmvReplySave', { name, html: draft }, ok => {
			save.disabled = false;
			if (!ok) {
				formState(t('REPLY_NOT_SAVED'));
				return;
			}
			search.value = '';
			render();
			showForm(false);
		});
	};

	// keep SnappyMail's shortcuts, and the dialog's own Esc, out of the menu
	const onKey = e => {
		e.stopPropagation();
		if ('Escape' === e.key) {
			e.preventDefault();
			menu.classList.contains('mv-reply-saving') ? showForm(false) : close();
		} else if ('Enter' === e.key && e.target === search) {
			e.preventDefault();
			list.querySelector('.mv-saved-reply')?.click();
		}
	};

	const build = host => {
		menu = el(`<div class="mv-move-menu mv-saved-replies" tabindex="-1">
			<label class="mv-move-search"><i class="mi mi-search"></i><input type="search" autocomplete="off"></label>
			<div class="mv-move-list"></div>
			<button type="button" class="mv-reply-add"><i class="mi mi-add"></i><span></span></button>
			<form>
				<input type="text" name="name" maxlength="100" autocomplete="off">
				<div class="mv-reply-text"></div>
				<div class="mv-reply-hint"></div>
				<div class="mv-reply-buttons"><button type="button"></button><button type="submit"></button></div>
			</form>
		</div>`);
		search = menu.querySelector('[type="search"]');
		list = menu.querySelector('.mv-move-list');
		form = menu.querySelector('form');
		search.placeholder = t('REPLY_SEARCH');
		form.name.placeholder = t('REPLY_NAME');
		menu.querySelector('.mv-reply-add span').textContent = t('REPLY_ADD');
		form.querySelector('.mv-reply-buttons [type="button"]').textContent = rl.i18n('GLOBAL/CANCEL');

		search.addEventListener('input', render);
		form.name.addEventListener('input', () => formState());
		form.addEventListener('submit', safe('save reply', submit));
		form.querySelector('.mv-reply-buttons [type="button"]').addEventListener('click', () => showForm(false));
		menu.querySelector('.mv-reply-add').addEventListener('click', startSaving);
		form.before(fields.bar(t('REPLY_FIELDS'), insertField));
		menu.addEventListener('keydown', onKey);
		document.addEventListener('mousedown', e =>
			menu.contains(e.target) || button.contains(e.target) || close());
		addEventListener('resize', close);
		// inside the compose dialog: anything outside a modal <dialog> is drawn behind it
		host.append(menu);
	};

	const open = host => {
		menu || build(host);
		if (isOpen()) {
			close();
			return;
		}
		asking = search.value = '';
		failed = false;
		menu.classList.add('show');
		render();
		const r = button.getBoundingClientRect(), h = host.getBoundingClientRect();
		menu.style.top = Math.round(r.bottom - h.top + 4) + 'px';
		menu.style.left = Math.round(Math.max(8, Math.min(r.left - h.left, h.width - menu.offsetWidth - 8))) + 'px';
		showForm(false);
		// every time: another window or device may have changed them
		request('NcmvReplies', {}, ok => {
			failed = !ok && !loaded;
			asking || render();
			document.activeElement === menu && replies.length && search.focus();
		});
	};

	NcModernView.onView('PopupsCompose', () => {
		const bar = document.getElementById('PopupsCompose')?.content.querySelector('header.mv-cp-bar');
		if (bar && !bar.querySelector('.mv-cp-replies')) {
			bar.querySelector('[data-bind*="contactsCommand"], #composeUploadButton')
				?.after(el('<a class="mv-btn mv-cp-replies"><i class="mi mi-quickreply"></i></a>'));
		}
	});

	NcModernView.onBuild('PopupsCompose', (compose, dom) => {
		view = compose;
		button = dom?.querySelector('.mv-cp-replies');
		if (!button) {
			return;
		}
		button.title = t('REPLIES');
		// the editor keeps its selection: it is what gets saved or replaced
		button.addEventListener('mousedown', e => e.preventDefault());
		button.addEventListener('click', safe('saved replies', () => text.editor(view) && open(dom)));
	});

})(window.rl);
