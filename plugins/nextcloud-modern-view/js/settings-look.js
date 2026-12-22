/**
 * Nextcloud Modern View: the settings pages in the look of the mailbox (css/settings.css): a page
 * title, one card per section, and the toolbar's icons instead of core's symbols.
 *
 * No template is replaced. A settings page is announced with rl-view-model.create just before its
 * template is bound; at that moment the template's elements are grouped and marked, so every
 * binding, id and class stays, and pages of other plugins get the look too. Pages that are already
 * in the plugin's own style (.mv-flt: Filters, Tags) are left alone.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		// symbol in core's templates → icon
		GLYPHS = { '🗑': 'delete', '👁': 'visibility', '🔒': 'lock', '🔓': 'lock-open', '🔑': 'key',
			'✔': 'check', '✍': 'signature', '▶': 'play-arrow', '✚': 'add', '🔧': 'settings', '⬅': 'arrow-back' },
		CLASSES = { 'icon-user-add': 'add', 'icon-folder-add': 'add', 'icon-check-mark-circle-two': 'notifications' },
		MENU = { general: 'settings', contacts: 'contacts', accounts: 'manage-accounts', filters: 'filter-list',
			security: 'verified-user', folders: 'folder', themes: 'palette', tags: 'label', searchfilters: 'search',
			autoreply: 'reply',
			sieve: 'code' },
		iconOf = text => GLYPHS[text.replace(/\uFE0F/g, '').trim()],
		template = id => document.getElementById(id)?.content,
		isHead = node => 1 === node.nodeType && node.matches('.legend'),
		// in a wrapper around a section; the heading of a <details> is its summary
		hasHead = node => 1 === node.nodeType && !!node.querySelector('.legend');

	const iconize = root => {
		root.querySelectorAll('.fontastic').forEach(el => {
			const icon = !el.children.length && iconOf(el.textContent);
			if (icon) {
				el.classList.remove('fontastic');
				el.classList.add('mv-set-ic');
				el.replaceChildren(Element.fromHTML(`<i class="mi mi-${icon}"></i>`));
			} else if (el.matches('.drag-handle')) {
				el.classList.remove('fontastic');
				el.classList.add('mv-grip');
				el.replaceChildren();
			}
		});
		Object.entries(CLASSES).forEach(([old, icon]) => root.querySelectorAll('.' + old).forEach(el => {
			el.classList.remove(old);
			el.classList.add('mi', 'mi-' + icon);
		}));
		// the translation replaces everything inside these buttons, so the icon is drawn by the CSS
		root.querySelectorAll('[data-icon]').forEach(el => {
			const icon = iconOf(el.dataset.icon);
			if (icon) {
				el.removeAttribute('data-icon');
				el.classList.add('mv-set-icon', 'mi-' + icon);
			}
		});
	};

	// a section inside a "<!-- ko if -->" block can't be moved without breaking the block
	const inBlock = nodes => {
		let depth = 0;
		return nodes.some(node => {
			if (8 === node.nodeType) {
				depth += /^\s*ko\s/.test(node.data) ? 1 : /^\s*\/ko\s*$/.test(node.data) ? -1 : 0;
			}
			return 0 < depth && (isHead(node) || hasHead(node));
		});
	};
	const isContent = node => 1 === node.nodeType
		? !node.matches('br')
		: 8 === node.nodeType && /^\s*ko\s/.test(node.data);

	// the first heading becomes the page's title; what follows each heading goes into a card
	const cards = (root, page) => {
		const nodes = [...root.childNodes];
		let card = null;
		if (inBlock(nodes)) {
			return;
		}
		nodes.forEach(node => {
			if (hasHead(node)) {
				card = null;
				node.matches('details') ? node.classList.add('mv-set-card') : cards(node, page);
			} else if (isHead(node) && !page.titled) {
				page.titled = true;
				card = null;
				node.classList.add('mv-set-title');
			} else if (isHead(node) || card || (page.titled && isContent(node))) {
				if (!card || isHead(node)) {
					card = document.createElement('section');
					card.className = 'mv-set-card';
					node.before(card);
				}
				card.append(node);
			}
		});
	};

	const restyle = NcModernView.safe('settings look', id => {
		const root = template(id);
		if (!root || root.mvPatched || root.querySelector('.mv-flt')) {
			return;
		}
		root.mvPatched = true;
		iconize(root);
		if ('SettingsThemes' === id) {
			// the theme hides parts of this page by their position, so nothing may move
			root.querySelector('.legend')?.classList.add('mv-set-title');
		} else {
			cards(root, {});
		}
	});

	addEventListener('rl-view-model.create', e =>
		e.detail.viewModelDom?.closest?.('#V-SettingsPane') && restyle(e.detail.viewModelTemplateID));

	// the rows of the Folders page
	NcModernView.onView('SettingsPane', () => {
		const row = template('SettingsFolderItem');
		row && iconize(row);
	});

	NcModernView.onView('SettingsMenu', view => {
		view.mvSettingsIcon = item => 'mi-' + (MENU[item.route] || 'settings');
		// the folded menu shows only icons, so every entry needs a tooltip
		view.mvSettingsTip = item => '[title]' + item.label;
		const root = template('SettingsMenu'),
			link = root?.querySelector('nav a'),
			back = root?.querySelector('.btn[data-i18n="GLOBAL/BACK"]'),
			bind = link?.getAttribute('data-bind') || '',
			label = /,\s*'data-i18n':\s*label/;
		root && iconize(root);
		root?.querySelector('.toggleLeft')?.setAttribute('data-i18n', '[title]MODERN_VIEW/SETTINGS_TOGGLE');
		if (back) {
			back.dataset.i18n = '[title]GLOBAL/BACK';
			back.append(Element.fromHTML('<span data-i18n="GLOBAL/BACK"></span>'));
		}
		if (label.test(bind)) {
			link.setAttribute('data-bind', bind.replace(label, ", 'data-i18n': $root.mvSettingsTip($data)"));
			link.append(Element.fromHTML('<i class="mi" data-bind="css: $root.mvSettingsIcon($data)"></i>'),
				Element.fromHTML('<span data-bind="attr: { \'data-i18n\': label }"></span>'));
		}
	});

})(window.rl);
