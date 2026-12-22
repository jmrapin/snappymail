/**
 * Nextcloud Modern View: the mail list in groups, as in Outlook: Today, Yesterday, This week,
 * Last week, Earlier this month, then one group per month (css/list-groups.css). A click on a
 * group's heading folds it.
 *
 * Core already has a grouped list (template MailMessageList, "listGrouped"), but only when the user
 * turns it on in Settings → General, and with one group per day. Here it is on whenever the list
 * is sorted by date, and the groups are core's view members groupedList / listGrouped, replaced
 * before the template is bound. Core's grouping by sender (sorted by From, with that setting on)
 * stays as core makes it. Weeks start on Monday.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = key => NcModernView.t(key),
		// folded headings, by group: kept while the page is open, also when the list reloads
		closed = new Map(),
		closedOf = id => closed.get(id) || closed.set(id, ko.observable(false)).get(id),
		template = document.getElementById('MailMessageList')?.content,
		heading = template?.querySelector('.messageListPlace .groupLabel');

	const dayStart = (d, back = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).getTime();

	// [id, heading] of the group a message of that time belongs to
	const bucket = (ms, now) => {
		const sinceMonday = (now.getDay() + 6) % 7;
		if (ms >= dayStart(now)) {
			return ['today', t('GROUP_TODAY')];
		}
		if (ms >= dayStart(now, 1)) {
			return ['yesterday', t('GROUP_YESTERDAY')];
		}
		if (ms >= dayStart(now, sinceMonday)) {
			return ['week', t('GROUP_THIS_WEEK')];
		}
		if (ms >= dayStart(now, sinceMonday + 7)) {
			return ['last-week', t('GROUP_LAST_WEEK')];
		}
		if (ms >= new Date(now.getFullYear(), now.getMonth(), 1).getTime()) {
			return ['month', t('GROUP_THIS_MONTH')];
		}
		const d = new Date(ms), thisYear = d.getFullYear() === now.getFullYear();
		return ['m' + d.getFullYear() + '-' + d.getMonth(),
			d.toLocaleDateString([], thisYear ? { month: 'long' } : { month: 'long', year: 'numeric' })];
	};

	// consecutive messages of the same group, so an oldest-first list works the same way
	const byDate = messages => {
		const now = new Date(), groups = [];
		let current;
		messages.forEach(msg => {
			const [id, label] = bucket(msg.dateTimestamp() * 1000, now);
			if (id !== current?.id) {
				current = { id, label, search: '', messages: [], closed: closedOf(id) };
				groups.push(current);
			}
			current.messages.push(msg);
		});
		return groups;
	};

	if (!heading) {
		return;
	}

	// the heading folds its group instead of searching for it
	heading.removeAttribute('data-i18n');
	heading.setAttribute('data-bind', 'click: $root.mvGroupToggle, css: { \'mv-closed\': closed }');
	heading.replaceChildren(Element.fromHTML('<i class="mi mi-keyboard-arrow-down"></i>'),
		Element.fromHTML('<span class="mv-group-name" data-bind="text: label"></span>'),
		Element.fromHTML('<span class="mv-group-count" data-bind="text: messages.length"></span>'));
	[...heading.parentNode.childNodes].forEach(node => {
		if (8 === node.nodeType && 'ko foreach: messages' === node.nodeValue.trim()) {
			node.nodeValue = ' ko foreach: $root.mvGroupMessages($data) ';
		}
	});

	NcModernView.onView('MailMessageList', view => {
		const coreGrouped = view.listGrouped, coreGroups = view.groupedList, list = rl.app.messageList;
		// sortText starts with 📅 when sorted by date (newest or oldest first)
		const dateSorted = NcModernView.computed('list sorted by date',
			() => String(view.sortText()).startsWith('📅'), false);
		view.listGrouped = NcModernView.computed('list grouped',
			() => coreGrouped() || (dateSorted() && !list.threadUid?.()), false);
		view.groupedList = NcModernView.computed('list groups', () => dateSorted()
			? byDate(list())
			: coreGroups().map(group => Object.assign(group, { closed: closedOf('from ' + group.id) })), []);
		view.mvGroupMessages = group => group.closed() ? [] : group.messages;
		view.mvGroupToggle = NcModernView.safe('list group fold', group => {
			group.closed(!group.closed());
			return false;
		}, false);
	});

})(window.rl);
