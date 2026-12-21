/**
 * Nextcloud Modern View: a "More" (⋯) button at the end of the HTML editor's toolbar, with the
 * buttons that are rarely used (text direction) in a small menu, so the toolbar fits narrow windows.
 *
 * Core's SquireUI fires "squire-toolbar" with its action list just before it builds the buttons:
 * the groups in MOVED are taken out of that list there, and their actions (core's commands and
 * EDITOR/ titles, icons from js/editor-toolbar.js, whose listener runs first) become menu items.
 * The menu goes in the editor's dialog, as anything outside a modal <dialog> is drawn behind it.
 */
(rl => {
	if (!rl) {
		return;
	}

	// toolbar groups that go into the menu, in this order
	const MOVED = ['dir'];

	const safe = NcModernView.safe, el = html => Element.fromHTML(html);

	const place = (menu, button) => {
		const host = menu.parentElement.getBoundingClientRect(), r = button.getBoundingClientRect();
		menu.style.top = Math.round(r.bottom - host.top + 4) + 'px';
		menu.style.left = Math.round(Math.max(8, Math.min(r.right - host.left - menu.offsetWidth,
			host.width - menu.offsetWidth - 8))) + 'px';
	};

	const item = (action, cfg, close) => {
		const a = el('<a href="#" class="mv-move-item" tabindex="0"><span></span></a>');
		a.prepend(el(cfg.html));
		a.querySelector('span').textContent = rl.i18n('EDITOR/' + action.toUpperCase());
		// the editor keeps its selection: the command works on it
		a.addEventListener('mousedown', e => e.preventDefault());
		a.addEventListener('click', safe('editor more ' + action, e => {
			e.preventDefault();
			close();
			cfg.cmd(a);
		}));
		return a;
	};

	const build = (button, groups) => {
		const menu = el('<div class="mv-move-menu mv-editor-more" tabindex="-1"></div>'),
			close = () => menu.classList.remove('show');
		groups.forEach(group => Object.entries(group).forEach(([action, cfg]) =>
			menu.append(item(action, cfg, close))));
		menu.addEventListener('keydown', e => {
			e.stopPropagation();
			if ('Escape' === e.key) {
				e.preventDefault();
				close();
			}
		});
		document.addEventListener('mousedown', e => menu.contains(e.target) || button.contains(e.target) || close());
		addEventListener('resize', close);
		(button.closest('dialog') || document.body).append(menu);
		return menu;
	};

	addEventListener('squire-toolbar', safe('editor more', e => {
		const actions = e.detail?.actions;
		const groups = MOVED.filter(key => actions?.[key]).map(key => actions[key]);
		if (!groups.length) {
			return;
		}
		MOVED.forEach(key => delete actions[key]);
		let menu;
		const more = {
			html: '<i class="mi mi-more-horiz"></i>',
			cmd: safe('editor more open', button => {
				menu ||= build(button, groups);
				menu.classList.toggle('show') && place(menu, button);
			})
		};
		actions.mvMore = { mvMore: more };
		// core sets each title from its own EDITOR/ texts, right after this event: ours comes after it
		queueMicrotask(safe('editor more title', () => more.input && (more.input.title = rl.i18n('GLOBAL/MORE'))));
	}));

})(window.rl);
