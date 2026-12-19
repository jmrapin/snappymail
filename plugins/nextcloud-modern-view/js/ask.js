/**
 * Nextcloud Modern View: NcModernView.ask(), a question in core's Ask popup with a title, a line of
 * text and our own button labels (look: css/delete-ask.css).
 *
 *   NcModernView.ask({ title, text, yes, no, onYes })
 *
 * Core calls the "no" action for Esc and ✕ too, so "no" must always be the harmless answer; it has
 * the focus, so Enter doesn't confirm by accident.
 */
(rl => {
	if (!rl) {
		return;
	}

	const esc = NcModernView.esc;
	let pending;

	NcModernView.ask = question => {
		pending = question;
		rl.app.ask.showModal([]);
	};

	NcModernView.onBuild('PopupsAsk', (view, dom) => {
		const onShow = view.onShow;
		if (!onShow || onShow.mvAskWrapped) {
			return;
		}
		view.onShow = function(...args) {
			const question = pending;
			pending = null;
			dom?.classList.toggle('mv-ask-own', !!question);
			if (!question) {
				return onShow.apply(this, args);
			}
			// core binds the text with html:
			onShow.call(this, `<div class="mv-ask-title">${esc(question.title)}</div>`
				+ `<div class="mv-ask-text">${esc(question.text)}</div>`, NcModernView.safe('ask', question.onYes));
			view.yesButton(question.yes);
			view.noButton(question.no);
			view.focusOnShow = '.buttonNo';
		};
		Object.assign(view.onShow, onShow, { mvAskWrapped: true });
	});

})(window.rl);
