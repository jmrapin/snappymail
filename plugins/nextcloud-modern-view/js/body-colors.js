/**
 * Nextcloud Modern View: readable message colours in dark mode, the way Outlook does it.
 *
 * Core shows HTML mail on the theme's dark background but keeps the colours the sender set, so
 * black text (Outlook and Word mail set it explicitly) ends up black on dark grey. When the
 * reading pane is dark, every text element whose colour is hard to read on its background gets
 * the same hue lighter (WCAG contrast 4.5:1), and light boxes (white tables, pale highlights)
 * are darkened. Images are left alone. The sun button (mvBodyLight) shows the original colours
 * on a white page instead. Only inline styles are changed, and undone before every new pass.
 * Needs body-watch.js (onBody) and color.js.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		SKIP = new Set(['IMG', 'SVG', 'VIDEO', 'PICTURE', 'CANVAS', 'STYLE', 'SCRIPT', 'BR', 'HR', 'WBR']),
		MAX_ELEMENTS = 8000, // very long mails: fix the first part rather than freeze the pane
		C = () => NcModernView.color,

		undo = part => {
			(part.mvColorFixes || []).forEach(([el, prop, value, priority]) =>
				value ? el.style.setProperty(prop, value, priority) : el.style.removeProperty(prop));
			part.mvColorFixes = [];
		},

		// the reading pane's own background behind the part (the part itself is transparent)
		paneBackground = part => {
			for (let el = part.parentElement; el; el = el.parentElement) {
				const bg = C().parse(getComputedStyle(el).backgroundColor);
				if (bg && 0.5 < bg.a) {
					return bg;
				}
			}
			return null;
		},

		// read every style first: writing between reads makes the browser restyle each time
		read = part => [part, ...part.querySelectorAll('*')]
			.filter(el => !SKIP.has(el.tagName.toUpperCase()))
			.slice(0, MAX_ELEMENTS)
			.map(el => {
				const cs = getComputedStyle(el), color = C().parse(cs.color);
				return {
					el: el,
					bg: C().parse(cs.backgroundColor),
					image: 'none' !== cs.backgroundImage,
					color: color,
					text: !!color && 0.1 < color.a && NcModernView.bodyText.has(el)
						&& NcModernView.bodyText.shown(el, cs)
				};
			}),

		plan = (items, pane) => {
			const paneL = C().lightness(pane), under = new Map(), writes = [];
			items.forEach(({ el, bg, image, color, text }) => {
				const parent = under.get(el.parentElement) || { bg: pane, picture: false };
				let behind = parent.bg;
				// on a background picture (banners, headers) nothing is changed: its text and
				// colours were made for that picture, which stays as it is
				const picture = parent.picture || image;
				if (!picture && bg && 0.5 < bg.a) {
					const dark = C().darken(bg, paneL);
					dark && writes.push([el, 'background-color', C().css(dark)]);
					behind = dark || bg;
				}
				under.set(el, { bg: behind, picture: picture });
				const readable = !picture && text && C().readable(color, behind);
				readable && writes.push([el, 'color', C().css(readable)]);
			});
			return writes;
		},

		apply = (part, writes) => writes.forEach(([el, prop, value]) => {
			part.mvColorFixes.push([el, prop, el.style.getPropertyValue(prop), el.style.getPropertyPriority(prop)]);
			el.style.setProperty(prop, value, 'important');
		});

	NcModernView.onView('MailMessageView', view => {
		view.mvBodyLight = ko.observable(false); // sun button: original colours on white
		view.mvBodyDark = ko.observable(false); // the pane is dark, so the button is offered

		view.mvBodyLightIcon = NcModernView.computed('mvBodyLightIcon',
			() => view.mvBodyLight() ? 'mi-dark-mode' : 'mi-light-mode', 'mi-light-mode');
		view.mvBodyLightTitle = NcModernView.computed('mvBodyLightTitle',
			() => NcModernView.t(view.mvBodyLight() ? 'DARK_COLORS' : 'ORIGINAL_COLORS'), '');
		view.mvToggleBodyLight = () => {
			view.mvBodyLight(!view.mvBodyLight());
			NcModernView.refreshBody();
			return false;
		};
		// each message opens in dark mode colours again
		view.message.subscribe(() => view.mvBodyLight(false));
	});

	NcModernView.onBody((part, view) => {
		undo(part);
		const pane = paneBackground(part), dark = !!pane && C().luminance(pane) < 0.18;
		view.mvBodyDark(dark);
		part.classList.toggle('mv-body-light', dark && view.mvBodyLight());
		dark && !view.mvBodyLight() && apply(part, plan(read(part), pane));
	});

	// the colour scheme can change while a message is open: the system setting, or SnappyMail's
	// light / dark / system choice, which core's Theme store keeps in #rl-app[data-color-scheme]
	matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => NcModernView.refreshBody());
	const app = document.getElementById('rl-app');
	app && new MutationObserver(() => NcModernView.refreshBody())
		.observe(app, { attributes: true, attributeFilter: ['data-color-scheme'] });

})(window.rl);
