/**
 * Nextcloud Modern View: colour helpers for the dark mode message colours (body-colors.js).
 * Works on computed CSS colours ("rgb(…)" / "rgba(…)"); anything else (oklch(), color()) is left
 * alone by returning null. Contrast follows WCAG 2 (relative luminance, 4.5:1 for body text).
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)),

		parse = s => {
			const m = /^rgba?\(([^)]+)\)$/.exec(String(s).trim());
			if (!m) {
				return null;
			}
			const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
			return 3 > p.length || p.some(isNaN) ? null : { r: p[0], g: p[1], b: p[2], a: 3 < p.length ? p[3] : 1 };
		},

		channel = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4,
		luminance = c => 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b),
		contrast = (a, b) => {
			const x = luminance(a), y = luminance(b);
			return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
		},

		toHsl = c => {
			const r = c.r / 255, g = c.g / 255, b = c.b / 255,
				max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
			if (!d) {
				return { h: 0, s: 0, l: l, a: c.a };
			}
			const s = d / (1 - Math.abs(2 * l - 1)),
				h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
			return { h: (h * 60 + 360) % 360, s: s, l: l, a: c.a };
		},

		fromHsl = ({ h, s, l, a }) => {
			const k = n => (n + h / 30) % 12, q = s * Math.min(l, 1 - l),
				f = n => 255 * (l - q * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)));
			return { r: f(0), g: f(8), b: f(4), a: a };
		},

		withLightness = (c, l) => fromHsl({ ...toHsl(c), l: clamp(l, 0, 1) });

	NcModernView.color = {
		parse: parse,
		luminance: luminance,
		css: c => `rgb(${Math.round(c.r)} ${Math.round(c.g)} ${Math.round(c.b)} / ${c.a})`,

		// text colour readable on bg (same hue), or null when it already is. Like Outlook, the
		// lightness is mirrored (black -> near white, navy -> light blue), and moved further if that
		// still misses the contrast.
		readable: (color, bg, min = 4.5) => {
			if (contrast(color, bg) >= min) {
				return null;
			}
			const up = luminance(bg) < 0.18, l = toHsl(color).l;
			let lo = l, hi = up ? 1 : 0;
			// the lightness closest to the original that still reaches the contrast
			for (let i = 0; i < 12; ++i) {
				const mid = (lo + hi) / 2;
				contrast(withLightness(color, mid), bg) >= min ? hi = mid : lo = mid;
			}
			const mirrored = up ? Math.min(1 - l, 0.92) : Math.max(1 - l, 0.08),
				result = withLightness(color, up ? Math.max(hi, mirrored) : Math.min(hi, mirrored)),
				grey = up ? 235 : 20;
			return contrast(result, bg) >= min ? result : { r: grey, g: grey, b: grey, a: 1 };
		},

		// a light background turned dark (same hue), or null for one that is already dark enough:
		// white becomes the pane's own lightness, lighter tints stay a little apart from it
		darken: (bg, paneLightness) => {
			const hsl = toHsl(bg);
			return 0.6 < hsl.l ? fromHsl({ ...hsl, s: hsl.s * 0.6, l: paneLightness + (1 - hsl.l) * 0.5 }) : null;
		},

		lightness: c => toHsl(c).l
	};

})(window.rl);
