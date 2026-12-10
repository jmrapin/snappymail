/**
 * Nextcloud Modern View: tells body-colors.js and body-zoom.js when a message body is on screen.
 *
 * Core keeps every opened body as a .b-text-part inside .bodyText and only toggles their hidden
 * attribute; HTML / plain view and "show images" replace a part's content (Message.viewBody).
 * NcModernView.onBody(fn) calls fn(part, view) for the visible part after each such change,
 * once per animation frame, and NcModernView.refreshBody() asks for it again (theme or setting
 * changed). The callbacks only touch inline styles, which this observer does not watch.
 */
(rl => {
	if (!rl) {
		return;
	}

	const handlers = [];
	let refresh = () => {};

	NcModernView.onBody = fn => handlers.push(fn);
	NcModernView.refreshBody = () => refresh();

	// Text the reader actually sees. Mail often hides a preview line (display:none, font-size 0/1px,
	// transparent text): raising its size or fixing its colour would make it appear.
	NcModernView.bodyText = {
		has: el => [...el.childNodes].some(n => 3 === n.nodeType && '' !== n.nodeValue.trim()),
		shown: (el, cs) => 'hidden' !== cs.visibility && 0 < parseFloat(cs.opacity)
			&& 1 < parseFloat(cs.fontSize) && 0 < el.getClientRects().length
	};

	NcModernView.onBuild('MailMessageView', (view, dom) => {
		const bodies = dom.querySelector('.bodyText');
		if (!bodies) {
			return;
		}
		let queued = false;
		const run = () => {
			queued = false;
			const part = [...bodies.children].find(el => !el.hidden);
			part && handlers.forEach(fn => NcModernView.safe('onBody', fn)(part, view));
		};
		refresh = () => queued || (queued = true, requestAnimationFrame(run));

		new MutationObserver(refresh).observe(bodies, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ['hidden']
		});
	});

})(window.rl);
