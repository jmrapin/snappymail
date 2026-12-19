/**
 * Nextcloud Modern View: the Tags ▾ menu for several ticked messages (js/onebar-model.js).
 *
 * Core only tags the open message. Its MessageSetKeyword action takes a list of UIDs, so one
 * request tags them all. A tag that only some of the messages have shows a dash; clicking it adds
 * the tag to the rest, clicking a tag they all have removes it. With "select all in this folder"
 * (js/select-all.js) the page's state decides the direction for the whole folder, as for Read and
 * Flag.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		ICON = { all: 'mi-check-box', some: 'mi-indeterminate-check-box', none: 'mi-check-box-outline-blank' },
		store = () => rl.app.messageList;

	const state = (messages, flag) => {
		const n = messages.filter(msg => msg.flags().includes(flag)).length;
		return n ? (n < messages.length ? 'some' : 'all') : 'none';
	};

	const tickedUids = messages => NcModernView.selectAll?.size()
		? [...store().listCheckedOrSelectedUidsWithSubMails()]
		: messages.map(msg => msg.uid);

	const setTag = (messages, keyword, on, uids = tickedUids(messages)) => {
		const flag = keyword.toLowerCase();
		uids.length && rl.app.Remote.request('MessageSetKeyword', NcModernView.safe('set tag', error => {
			if (error) {
				alert(rl.i18n('NOTIFICATIONS/MailServerError'));
				return;
			}
			messages.forEach(msg => {
				const has = msg.flags().includes(flag);
				on ? has || msg.flags.push(flag) : has && msg.flags.remove(flag);
			});
		}), {
			folder: messages[0].folder,
			uids: uids.join(','),
			keyword: keyword,
			setAction: on ? 1 : 0
		});
	};

	NcModernView.tags = {
		// the open message's options (js/header.js, mvTagOptions), with the icon the menu shows
		single: options => options.map(tag => ({
			...tag,
			icon: tag.checked ? ICON.all : ICON.none
		})),

		ticked: messages => NcModernView.menuTags(messages[0]?.tagOptions() || [],
			tag => 'none' !== state(messages, tag.value.toLowerCase())
		).map(tag => {
			const has = state(messages, tag.value.toLowerCase());
			return {
				color: tag.color,
				value: tag.value,
				label: tag.label,
				icon: ICON[has],
				toggle: () => setTag(messages, tag.value, 'all' !== has)
			};
		}),

		// the × of a label on the open message (js/tag-labels.js): that message only
		remove: (msg, keyword) => setTag([msg], keyword, false, [msg.uid]),

		// same question and clean-up as core's newTag()
		create: messages => {
			const keyword = prompt(rl.i18n('MESSAGE/NEW_TAG'), '')?.replace(/[\s\\]+/g, ''),
				folder = messages.length && NcModernView.findFolder(messages[0].folder);
			if (!keyword || !folder) {
				return;
			}
			if (!folder.optionalTags().some(tag => tag.toLowerCase() === keyword.toLowerCase())) {
				folder.permanentFlags.push(keyword);
				// core leaves out keywords with a meaning of their own ($junk, $forwarded, …)
				if (!folder.optionalTags().includes(keyword)) {
					folder.permanentFlags.remove(keyword);
					return;
				}
			}
			NcModernView.tagPrefs.isHidden(keyword) && NcModernView.tagPrefs.change(p =>
				p.hidden = p.hidden.filter(flag => flag !== keyword.toLowerCase()));
			setTag(messages, keyword, true);
		}
	};

})(window.rl);
