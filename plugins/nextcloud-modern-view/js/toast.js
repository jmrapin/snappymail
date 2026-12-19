/**
 * Nextcloud Modern View: the short messages at the bottom, with a button such as "Undo"
 * (used by js/undo.js and js/undo-send.js; css/toast.css).
 *
 *   const toast = NcModernView.toast();
 *   toast.show('Moved to Trash', 10000, { label: 'Undo', run: fn, key: 'mod+Z' });
 *
 * Each caller has its own message, so one feature can't replace another's button; messages shown
 * at the same time stand above each other.
 */
(rl => {
	if (!rl) {
		return;
	}

	let box;

	const build = () => {
		if (!box) {
			box = Element.fromHTML('<div class="mv-toasts"></div>');
			(document.getElementById('rl-app') || document.body).append(box);
		}
		const node = Element.fromHTML('<div class="mv-toast" role="status" hidden><span></span>'
			+ '<button type="button" class="mv-toast-btn"></button>'
			+ '<button type="button" class="mv-toast-x"><i class="mi mi-close"></i></button></div>');
		node.children[2].title = rl.i18n('GLOBAL/CLOSE');
		box.append(node);
		return node;
	};

	NcModernView.toast = () => {
		let node, timer, lifetime = 0, action = null;

		const hide = () => {
			clearTimeout(timer);
			action = null;
			node && (node.hidden = true);
		};
		const startTimer = () => {
			clearTimeout(timer);
			lifetime && (timer = setTimeout(hide, lifetime));
		};
		const run = NcModernView.safe('toast button', () => action?.run());
		const create = () => {
			node = build();
			const [, button, close] = node.children;
			button.addEventListener('click', run);
			close.addEventListener('click', hide);
			// it doesn't disappear under the pointer
			node.addEventListener('mouseenter', () => clearTimeout(timer));
			node.addEventListener('mouseleave', () => node.hidden || startTimer());
		};

		return {
			hide: hide,
			// ms 0: stays until it is replaced, hidden or closed
			show: (text, ms, button) => {
				node || create();
				const [label, btn] = node.children;
				action = button || null;
				lifetime = ms;
				label.textContent = text;
				btn.hidden = !button;
				btn.textContent = btn.title = button?.label || '';
				button?.key ? btn.setAttribute('data-mv-key', button.key) : btn.removeAttribute('data-mv-key');
				node.hidden = false;
				startTimer();
			},
			// presses the button, for a shortcut; false when there is none
			press: () => action ? (run(), true) : false,
			// takes the message out of the page for good
			remove: () => {
				hide();
				node?.remove();
				node = null;
			}
		};
	};

})(window.rl);
