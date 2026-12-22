/**
 * Nextcloud Modern View: the Sieve script popup and the rule window (templates/PopupsSieveScript.html,
 * PopupsFilter.html; css/filters.css, css/rule-editor.css). The pages are js/rules-page.js (Settings →
 * Filters) and js/sieve-scripts.js (Settings → Sieve scripts).
 *
 * Core's filters are Sieve scripts. "rainloop.user" (allowFilters()) is the one SnappyMail edits as
 * a list of rules; other scripts are raw Sieve. Only one script is active on the server.
 * Core's handlers rely on "this" (deleteFilter and saveScript use the popup, addFilter the script
 * model), so the templates call these bound helpers instead of core's methods directly. Core still
 * opens a script from .script-item .script-name and a rule from td.e-action (its onBuild).
 */
(rl => {
	if (!rl) {
		return;
	}

	const t = (key, values) => NcModernView.t(key, values),
		// handlers for click bindings: run fn, never follow the link
		handler = (label, fn) => {
			const safeFn = NcModernView.safe(label, fn);
			return (...args) => (safeFn(...args), false);
		};

	// one script: its rules
	NcModernView.onView('PopupsSieveScript', view => {
		view.mvT = key => rl.i18n(key);
		// core's summary comes as "(Move to "X")"
		view.mvRuleSub = filter => (filter.nameSub() || '').replace(/^\((.*)\)$/, '$1');
		view.mvToggleRule = handler('rule toggle', filter => {
			filter.enabled(!filter.enabled());
			view.script()?.hasChanges(true);
		});
		view.mvEditRule = handler('rule edit', filter => view.editFilter(filter));
		view.mvAskDeleteRule = handler('rule ask delete', filter => view.filterForDeletion(filter));
		view.mvDeleteRule = handler('rule delete', filter => view.deleteFilter(filter));
		view.mvAddRule = handler('rule add', () => view.addFilter.call(view.script()));
		view.mvSave = handler('script save', () => view.saveScript());
		view.mvToggleRaw = handler('script raw', () => view.toggleFiltersRaw());
		view.mvScriptTitle = NcModernView.computed('script title', () => view.script()?.allowFilters()
			? t('FILTERS_RULES_TITLE')
			: (view.script()?.name() || ''), '');
		view.mvNoRules = NcModernView.computed('script no rules',
			() => !!view.script()?.allowFilters() && !view.script().filters().length, false);
	});

	// one rule: conditions and action
	NcModernView.onView('PopupsFilter', view => {
		view.mvT = key => rl.i18n(key);
		view.mvRemoveCondition = handler('rule remove condition', condition => view.removeCondition(condition));
		view.mvManyConditions = NcModernView.computed('rule many conditions',
			() => 1 < (view.filter()?.conditions().length || 0), false);
		view.mvNoConditions = NcModernView.computed('rule no conditions',
			() => !(view.filter()?.conditions().length), true);
		view.mvNamed = NcModernView.computed('rule named', () => !!view.filter()?.name().trim(), false);
		// opened by "Create rule" (js/create-rule.js), the button saves to the server at once; from
		// Settings → Filters it only adds the rule to the list, which has its own Save
		view.mvDirect = ko.observable(false);
		view.filter.subscribe(() => view.mvDirect(false));
		view.mvSaveText = NcModernView.computed('rule save text',
			() => rl.i18n(view.mvDirect() ? 'GLOBAL/SAVE' : 'GLOBAL/DONE'), '');
		// js/create-rule.js fills this window in; ko.dataFor() on the dialog finds nothing, as Knoin
		// binds it with explicit bindings
		NcModernView.rulePopup = view;
		wrapSave(view);
	});

	// what core's verify() found missing; it only marks fields, which is easy to miss
	const problemOf = filter => {
		if (!filter) {
			return '';
		}
		if (filter.nameError()) {
			return t('RULE_NEED_NAME');
		}
		if (filter.conditions().some(condition => condition.valueError() || condition.valueSecondError())) {
			return t('RULE_NEED_CONDITION');
		}
		return filter.actionValueError() || filter.actionValueFourthError() ? t('RULE_NEED_ACTION') : '';
	};

	// says why the window stays open after Save / Done
	const wrapSave = view => {
		const save = view.saveFilter;
		view.mvProblem = ko.observable('');
		view.filter.subscribe(() => view.mvProblem(''));
		view.saveFilter = function(...args) {
			view.mvProblem('');
			try {
				save.apply(this, args);
			} catch (error) {
				console.error('[modern-view] rule save:', error);
				view.mvProblem(t('RULE_NOT_SAVED'));
				return;
			}
			view.modalVisible() && view.mvProblem(problemOf(view.filter()));
		};
	};

})(window.rl);
