/**
 * Nextcloud Modern View: align left / centre / right buttons in the HTML editor's toolbar.
 *
 * Squire can already align lines (setTextAlignment, used for the browser's own alignment command),
 * core just has no buttons for it. Core's SquireUI fires "squire-toolbar" with its action list just
 * before it builds the buttons, so a group added there becomes a toolbar group like the others.
 * The button of the current line is lit. That a line the selection only touches at its start is
 * left alone, is js/editor-fixes.js.
 */
(rl => {
	if (!rl) {
		return;
	}

	const ALIGN = { left: 'ALIGN_LEFT', center: 'ALIGN_CENTER', right: 'ALIGN_RIGHT' },
		BLOCKS = 'div,p,li,td,th,h1,h2,h3,h4,h5,h6,pre,blockquote';

	// the line's alignment as it shows, so also when an older mail or its parent sets it
	const current = (squire, range) => {
		const root = squire.getRoot(), node = range?.startContainer;
		if (!node || !root.contains(node)) {
			return '';
		}
		const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement,
			line = el.closest(BLOCKS),
			style = getComputedStyle(line && root.contains(line) ? line : root),
			rtl = 'rtl' === style.direction,
			// align="center" on an element computes to -webkit-center / -moz-center
			value = style.textAlign.replace(/^-\w+-/, '');
		return { start: rtl ? 'right' : 'left', end: rtl ? 'left' : 'right' }[value] || value;
	};

	// groups are drawn in the object's key order: put ours right after the lists and indents
	const insertGroup = (actions, group) => {
		const keys = Object.keys(actions),
			after = keys.slice(keys.indexOf('block') + 1).map(key => [key, actions[key]]);
		after.forEach(([key]) => delete actions[key]);
		actions.mvAlign = group;
		after.forEach(([key, value]) => actions[key] = value);
	};

	addEventListener('squire-toolbar', NcModernView.safe('editor alignment', e => {
		const squire = e.detail?.squire?.squire, actions = e.detail?.actions;
		if (!squire?.setTextAlignment || !actions) {
			return;
		}
		const group = {};
		Object.keys(ALIGN).forEach(side => group['align_' + side] = {
			html: `<i class="mi mi-format-align-${side}"></i>`,
			cmd: () => squire.setTextAlignment(side)
		});
		insertGroup(actions, group);

		const light = NcModernView.safe('editor alignment state', event => {
			const side = current(squire, event.detail?.range);
			Object.keys(ALIGN).forEach(key =>
				group['align_' + key].input?.classList.toggle('active', key === side));
		});
		// fired after every move of the cursor and every change of the lines
		squire.addEventListener('cursor', light);
		squire.addEventListener('select', light);

		// core sets each title from its own EDITOR/ texts, right after this event: ours come after it
		queueMicrotask(NcModernView.safe('editor alignment titles', () =>
			Object.entries(ALIGN).forEach(([side, key]) =>
				group['align_' + side].input.title = NcModernView.t(key))));
	}));

})(window.rl);
