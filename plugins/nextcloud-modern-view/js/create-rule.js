/**
 * Nextcloud Modern View: NcModernView.createRule({ name, from, to, subject, text }), used by
 * "Create rule" in Advanced search (js/advanced-search.js) and ☰ → Create rule… on an open message.
 * It goes to Settings → Filters and opens a new rule there, filled in (js/rules-page.js); its Save
 * puts the rule on the server at once.
 *
 * NcModernView.fillRule(filter, rule) turns the search fields into conditions of core's FilterModel.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		// search field → condition: [field, type, Sieve extension needed]
		CONDITIONS = {
			from: ['From', 'Contains'],
			to: ['Recipient', 'Contains'],
			subject: ['Subject', 'Contains'],
			text: ['Body', 'Text', 'body']
		};

	let toast;

	NcModernView.fillRule = (filter, rule) => {
		const capa = window.Sieve?.capa() || [];
		filter.name(rule.name || '');
		Object.entries(CONDITIONS).forEach(([key, [field, type, needs]]) => {
			const value = (rule[key] || '').trim();
			if (value && (!needs || capa.includes(needs))) {
				filter.addCondition();
				const condition = filter.conditions().at(-1);
				// field first: changing it clears the value
				condition.field(field);
				condition.type(type);
				condition.value(value);
			}
		});
		1 < filter.conditions().length && filter.conditionsType('All');
	};

	// the mail server takes rules (Sieve)
	NcModernView.canRule = () => !!rl.settings.get('Capa')?.Sieve;

	NcModernView.createRule = rule => {
		if (NcModernView.canRule()) {
			NcModernView.rules.create(rule || {});
		} else {
			(toast || (toast = NcModernView.toast())).show(t('RULE_UNAVAILABLE'), 8000);
		}
	};

	// ☰ → Create rule… on an open message: mail from its sender
	NcModernView.onView('MailMessageView', view => {
		view.mvCanRule = NcModernView.canRule();
		view.mvCreateRule = NcModernView.safe('create rule', () => {
			const sender = view.message()?.from?.[0];
			sender && NcModernView.createRule({
				name: t('RULE_FROM', { NAME: sender.name || sender.email }),
				from: sender.email
			});
			return false;
		}, false);
	});

})(window.rl);
