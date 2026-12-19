/**
 * Nextcloud Modern View: tags as small coloured labels, like Outlook's categories: in the message
 * list, under the subject of the open message (with a × to remove it) and as a dot in the Tags menu.
 *
 * Core knows colours for five tags only. Any other tag gets one from its name, so it keeps the
 * same colour everywhere and for everyone (with more tags than colours, some share one).
 * Core's MailMessageList template is NOT replaced, only patched here while it is still unbound.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		// colour classes of css/tags.css
		KNOWN = {
			$important: 'red', $label1: 'red', $label2: 'orange', $label3: 'green',
			$todo: 'blue', $label4: 'blue', $label5: 'purple'
		},
		OTHERS = ['teal', 'pink', 'brown', 'indigo', 'olive', 'cyan', 'grey', 'magenta'],
		// a list row is narrow: this many labels, then "+2"
		ROW_MAX = 1;

	NcModernView.tagColor = keyword => {
		const flag = keyword.toLowerCase();
		let hash = 0;
		for (const c of flag) {
			hash = (hash * 31 + c.codePointAt(0)) >>> 0;
		}
		return 'mv-tag-' + (KNOWN[flag] || OTHERS[hash % OTHERS.length]);
	};

	// The folder's optionalTags leave out keywords with a meaning of their own ($junk, $forwarded, …)
	const labels = msg => {
		const flags = msg?.flags?.() || [];
		return flags.some(flag => '\\' !== flag[0])
			? (NcModernView.findFolder(msg.folder)?.optionalTags() || [])
				.filter(tag => flags.includes(tag.toLowerCase()))
				.map(tag => ({
					value: tag,
					label: rl.i18n('MESSAGE_TAGS/' + tag.toLowerCase(), 0, tag),
					color: NcModernView.tagColor(tag)
				}))
			: [];
	};

	const rowLabels = msg => {
		const all = labels(msg).map(tag => ({ ...tag, title: tag.label })),
			rest = all.splice(ROW_MAX);
		rest.length && all.push({
			label: '+' + rest.length,
			color: 'mv-tag-more',
			title: rest.map(tag => tag.label).join(', ')
		});
		return all;
	};

	const ROW = '<div class="mv-row-tags" data-bind="foreach: $root.mvRowTags($data)">'
		+ '<span class="mv-tag" data-bind="text: label, css: color, attr: { title: title }"></span></div>';
	document.getElementById('MailMessageList')?.content.querySelectorAll('.messageListItem .senderParent')
		.forEach(sender => sender.after(Element.fromHTML(ROW)));

	NcModernView.onView('MailMessageList', view => {
		view.mvRowTags = NcModernView.safe('row tags', rowLabels, []);
	});

	NcModernView.onView('MailMessageView', view => {
		view.mvTags = NcModernView.computed('message tags', () => {
			const msg = view.message();
			return view.tagsAllowed() ? labels(msg).map(tag => ({
				...tag,
				removeTitle: NcModernView.t('TAG_REMOVE', { TAG: tag.label }),
				remove: () => (NcModernView.tags.remove(msg, tag.value), false)
			})) : [];
		}, []);
	});

})(window.rl);
