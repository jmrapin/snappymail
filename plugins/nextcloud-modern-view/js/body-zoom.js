/**
 * Nextcloud Modern View: text size of the message body.
 *
 * Minimum font size: text set smaller than MIN_PX by the sender (tiny footers, "designed" mail)
 * is raised to MIN_PX, as Apple Mail and phones do. Zoom: the A- / A+ buttons scale the whole
 * body (text and pictures) with CSS zoom on .bodyText, like Outlook's zoom; the level is kept
 * in localStorage. Needs body-watch.js (onBody). Only inline styles are changed, undone before
 * every new pass.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		ZOOM_KEY = 'mvBodyZoom',
		LEVELS = [80, 90, 100, 110, 125, 150, 175, 200],
		MIN_PX = 13,
		MAX_ELEMENTS = 8000,

		stored = () => {
			const value = parseInt(localStorage.getItem(ZOOM_KEY), 10);
			return LEVELS.includes(value) ? value : 100;
		},

		undo = part => {
			(part.mvFontFixes || []).forEach(([el, prop, value, priority]) =>
				value ? el.style.setProperty(prop, value, priority) : el.style.removeProperty(prop));
			part.mvFontFixes = [];
		},

		// read every size first, then write (see body-colors.js)
		raiseSmallText = part => {
			const writes = [];
			[part, ...part.querySelectorAll('*')].slice(0, MAX_ELEMENTS).forEach(el => {
				if (!NcModernView.bodyText.has(el)) {
					return;
				}
				const cs = getComputedStyle(el), size = parseFloat(cs.fontSize), line = parseFloat(cs.lineHeight);
				if (size < MIN_PX && NcModernView.bodyText.shown(el, cs)) {
					writes.push([el, 'font-size', MIN_PX + 'px']);
					// a fixed line height made for the small size would cut the raised text
					line && line < MIN_PX * 1.15 && writes.push([el, 'line-height', 'normal']);
				}
			});
			writes.forEach(([el, prop, value]) => {
				part.mvFontFixes.push([el, prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
				el.style.setProperty(prop, value, 'important');
			});
		};

	NcModernView.onView('MailMessageView', view => {
		view.mvZoom = ko.observable(stored());

		const step = dir => {
			const next = LEVELS[LEVELS.indexOf(view.mvZoom()) + dir];
			if (next) {
				view.mvZoom(next);
				localStorage.setItem(ZOOM_KEY, next);
			}
			return false;
		};
		view.mvZoomIn = () => step(1);
		view.mvZoomOut = () => step(-1);
		view.mvZoomInTitle = NcModernView.computed('mvZoomInTitle',
			() => NcModernView.t('ZOOM_IN', { PERCENT: view.mvZoom() }), '');
		view.mvZoomOutTitle = NcModernView.computed('mvZoomOutTitle',
			() => NcModernView.t('ZOOM_OUT', { PERCENT: view.mvZoom() }), '');
		view.mvCanZoomIn = NcModernView.computed('mvCanZoomIn', () => view.mvZoom() < LEVELS.at(-1), true);
		view.mvCanZoomOut = NcModernView.computed('mvCanZoomOut', () => view.mvZoom() > LEVELS[0], true);
	});

	NcModernView.onBuild('MailMessageView', (view, dom) => {
		const bodies = dom.querySelector('.bodyText');
		const zoom = NcModernView.safe('mvZoom', level => bodies && (bodies.style.zoom = 100 === level ? '' : level / 100));
		zoom(view.mvZoom());
		view.mvZoom.subscribe(zoom);
	});

	NcModernView.onBody(part => {
		undo(part);
		raiseSmallText(part);
	});

})(window.rl);
