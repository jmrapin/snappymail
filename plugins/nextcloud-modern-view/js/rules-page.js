/**
 * Nextcloud Modern View: Settings → Filters as Outlook's Rules page (templates/SettingsFilters.html,
 * css/rules-page.css): the rules of the "rainloop.user" script in a list, each change saved to the
 * server at once. Sieve scripts have their own tab (js/sieve-scripts.js).
 *
 * Core's view (Settings/User/Filters.js) still loads sieve.js and keeps "scripts". Every change to
 * the rules (new, edited, switched, deleted, moved) sets the script's hasChanges, so that is what
 * starts a save; core's save sets the body, which sets hasChanges again, so changes while a save
 * runs are ignored. NcModernView.rules.create() opens a filled-in new rule (js/create-rule.js).
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		sieve = NcModernView.sieve,
		handler = (label, fn) => {
			const safeFn = NcModernView.safe(label, fn);
			return (...args) => (safeFn(...args), false);
		};

	let waiting = null;

	NcModernView.onView('SettingsFilters', view => {
		const status = ko.observable(''), saving = ko.observable(false);
		let watched, timer;

		view.mvT = key => rl.i18n(key);
		view.mvScript = NcModernView.computed('rules script',
			() => view.scripts().find(script => script.allowFilters()) || null, null);
		view.mvOther = NcModernView.computed('rules other script', () => {
			const active = view.scripts().find(script => script.active());
			return active && !active.allowFilters() ? active.name() : '';
		}, '');
		view.mvOtherText = NcModernView.computed('rules other text',
			() => view.mvOther() ? t('RULES_OTHER_ACTIVE', { NAME: view.mvOther() }) : '', '');
		view.mvNoRules = NcModernView.computed('rules none',
			() => !view.loading() && !(view.mvScript()?.filters().length), false);
		view.mvManyRules = NcModernView.computed('rules many', () => 1 < (view.mvScript()?.filters().length || 0), false);
		view.mvBusy = NcModernView.computed('rules busy', () => view.loading() || saving(), false);
		view.mvStatus = status;
		view.mvRuleSub = filter => (filter.nameSub() || '').replace(/^\((.*)\)$/, '$1');

		const fail = error => {
			console.error('[modern-view] rules:', error);
			status(t('RULE_NOT_SAVED') + (error?.message ? ` (${error.message})` : ''));
		};

		const save = script => {
			saving(true);
			status(t('RULES_SAVING'));
			sieve.save(script)
				.then(() => sieve.activate(script))
				.then(other => status(other ? t('RULES_OTHER_ACTIVE', { NAME: other }) : t('RULES_SAVED')))
				.catch(fail)
				.finally(() => saving(false));
		};

		// a change to the rules: save it, once
		const watch = script => {
			watched?.dispose();
			watched = script?.hasChanges.subscribe(changed => {
				if (changed && !saving()) {
					clearTimeout(timer);
					timer = setTimeout(() => saving() || save(script), 300);
				}
			});
		};
		view.mvScript.subscribe(watch);
		watch(view.mvScript());

		view.mvEditing = ko.observable(false);

		// as Outlook: the rule editor takes the list's place; core's rule window opens, its content
		// moves into the page and the empty dialog closes (js/filters.js)
		const inline = popup => {
			const place = view.viewModelDom?.querySelector('.mv-rule-place');
			if (!place || !popup.mvParts) {
				return;
			}
			place.append(...popup.mvParts);
			popup.mvCloseDialog();
			popup.mvInline = () => view.mvEditing(false);
			view.mvEditing(true);
			place.closest('.mv-rules-page')?.scrollIntoView({ block: 'start' });
		};

		const openRule = async (rule, filter) => {
			const script = view.mvScript() || await sieve.rulesScript();
			const popup = filter ? await sieve.editRule(script, filter) : await sieve.newRule(script);
			if (!popup) {
				return;
			}
			inline(popup);
			// the rule window's button saves at once here
			popup.mvDirect(true);
			const model = popup.filter();
			rule && model && NcModernView.fillRule(model, rule);
			// as Outlook: a new rule starts with a condition to fill in
			filter || !model || model.conditions().length || model.addCondition();
		};
		view.mvBackToList = handler('rules back', () => NcModernView.rulePopup?.close());

		view.mvAddRule = handler('rules add', () => openRule().catch(fail));
		view.mvEditRule = handler('rules edit', filter => openRule(null, filter).catch(fail));
		view.mvToggleRule = handler('rules toggle', filter => {
			filter.enabled(!filter.enabled());
			view.mvScript()?.hasChanges(true);
		});
		view.mvAskDeleteRule = handler('rules ask delete', filter => filter.askDelete(true));
		view.mvDeleteRule = handler('rules delete', filter => view.mvScript()?.filters.remove(filter));
		view.mvUseRules = handler('rules use', () => view.mvScript() && view.enableScript(view.mvScript()));
		view.mvOpenSieve = handler('rules sieve tab', () => window.hasher.setHash('#/settings/sieve'));

		// Create rule from a search or a message, once the page has loaded its scripts
		const onShow = view.onShow;
		view.onShow = function(...args) {
			onShow?.apply(this, args);
			status('');
			if (waiting) {
				const rule = waiting;
				waiting = null;
				sieve.ready().then(() => openRule(rule)).catch(fail);
			}
		};
		NcModernView.rules = {
			create: rule => {
				// the tab keeps its element shown while another screen (the mailbox) is open
				const shown = /^#\/settings\/filters\b/.test(location.hash);
				shown ? sieve.ready().then(() => openRule(rule)).catch(fail) : (waiting = rule);
				shown || window.hasher.setHash('#/settings/filters');
			}
		};
	});

	// before the page has been built (first visit): it picks the rule up in onShow
	NcModernView.rules = {
		create: rule => {
			waiting = rule;
			window.hasher.setHash('#/settings/filters');
		}
	};

})(window.rl);
