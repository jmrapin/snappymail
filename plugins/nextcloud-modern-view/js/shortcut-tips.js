/**
 * Nextcloud Modern View: tooltips say the keyboard shortcut, e.g. "Reply (R)".
 *
 * Buttons carry data-mv-key="R" ("mod" = Ctrl, or ⌘ on a Mac). The shortcuts themselves are core's
 * (MessageList.js and MessageView.js, initShortcuts); the attributes only describe them, so check
 * them after an upstream change there. The text is added while the pointer is on the button and
 * removed afterwards: titles are written by core's translator and by bindings, and js/overflow.js
 * uses them as ☰ entries, so they have to stay plain the rest of the time.
 */
(rl => {
	if (!rl) {
		return;
	}

	const suffix = button => ' ('
		+ button.dataset.mvKey.replace('mod', window.shortcuts?.getMetaKey?.() || 'Ctrl') + ')';

	// the title without the shortcut
	NcModernView.plainTitle = button => {
		const title = button.title, end = button.dataset.mvKey && suffix(button);
		return end && title.endsWith(end) ? title.slice(0, -end.length) : title;
	};

	// entering or leaving the button itself, not moving between it and its icon
	const crossed = e => {
		const button = e.target.closest?.('[data-mv-key]');
		return button && !button.contains(e.relatedTarget) ? button : null;
	};

	document.addEventListener('mouseover', NcModernView.safe('shortcut tip', e => {
		const button = crossed(e), title = button && NcModernView.plainTitle(button);
		title && (button.title = title + suffix(button));
	}));
	document.addEventListener('mouseout', NcModernView.safe('shortcut tip', e => {
		const button = crossed(e);
		button?.title && (button.title = NcModernView.plainTitle(button));
	}));

})(window.rl);
