/**
 * Nextcloud Modern View: each user's own look of their tags: colour, name of the built-in ones,
 * and which ones the Tags menu leaves out. Edited in Settings → Tags (js/tag-settings.js), saved
 * with the mail account on the server (tag-manage.php), so it is the same on every computer.
 *
 * Core knows colours for five tags only. Any other tag gets one from its name until the user picks
 * one, so it has the same colour everywhere (with more tags than colours, some share one).
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		// colour classes of css/tags.css
		COLORS = ['red', 'orange', 'olive', 'green', 'teal', 'cyan', 'blue', 'indigo', 'purple',
			'magenta', 'pink', 'brown', 'grey'],
		KNOWN = {
			$important: 'red', $label1: 'red', $label2: 'orange', $label3: 'green',
			$todo: 'blue', $label4: 'blue', $label5: 'purple'
		},
		OTHERS = ['teal', 'pink', 'brown', 'indigo', 'olive', 'cyan', 'grey', 'magenta'],
		key = tag => tag.toLowerCase(),
		// PHP sends an empty list for an empty object
		object = value => Array.isArray(value) ? {} : { ...value };

	// Read when first asked for: the settings arrive after the plugin files. "changes" is what the
	// labels on screen subscribe to.
	const changes = ko.observable(0);
	let current;
	const read = () => {
		const saved = rl.pluginSettingsGet('nextcloud-modern-view', 'tags') || {};
		return {
			colors: object(saved.colors),
			names: object(saved.names),
			hidden: Array.isArray(saved.hidden) ? saved.hidden : []
		};
	};
	const prefs = () => {
		changes();
		return current ??= read();
	};

	const hashColor = flag => {
		let hash = 0;
		for (const c of flag) {
			hash = (hash * 31 + c.codePointAt(0)) >>> 0;
		}
		return OTHERS[hash % OTHERS.length];
	};
	const color = tag => {
		const flag = key(tag), own = prefs().colors[flag];
		return COLORS.includes(own) ? own : KNOWN[flag] || hashColor(flag);
	};

	const save = () => rl.pluginRemoteRequest(
		NcModernView.safe('save tag settings', error => error && alert(NcModernView.t('TAGS_NOT_SAVED'))),
		'NcmvTagSettings',
		{ settings: JSON.stringify(prefs()) }
	);

	NcModernView.tagPrefs = {
		COLORS,
		color,
		isHidden: tag => prefs().hidden.includes(key(tag)),

		// change(p => …) gets a copy to edit; every label on screen follows at once
		change: fn => {
			const { colors, names, hidden } = prefs(), next = {
				colors: { ...colors },
				names: { ...names },
				hidden: [...hidden]
			};
			fn(next);
			next.hidden = [...new Set(next.hidden)];
			current = next;
			changes(changes() + 1);
			save();
		}
	};

	NcModernView.tagColor = tag => 'mv-tag-' + color(tag);

	NcModernView.tagLabel = tag => prefs().names[key(tag)] || rl.i18n('MESSAGE_TAGS/' + key(tag), 0, tag);

	// a menu keeps a hidden tag that the message has, so it can be taken off
	NcModernView.menuTags = (options, inUse) => options
		.filter(tag => inUse(tag) || !NcModernView.tagPrefs.isHidden(tag.value))
		.map(tag => ({ ...tag, label: NcModernView.tagLabel(tag.value), color: NcModernView.tagColor(tag.value) }));

})(window.rl);
