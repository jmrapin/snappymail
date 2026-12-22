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
		stepsDone(view);
		view.mvTitle = NcModernView.computed('rule title',
			() => t(view.isNew() ? 'RULE_TITLE_NEW' : 'RULE_TITLE_EDIT'), '');
		view.mvMatchOptions = NcModernView.computed('rule match', () => [
			{ id: 'All', name: rl.i18n('POPUPS_FILTER/SELECT_MATCH_ALL') },
			{ id: 'Any', name: rl.i18n('POPUPS_FILTER/SELECT_MATCH_ANY') }
		], []);
		// core's folder list starts with a nameless choice, which reads as a missing list
		const folders = view.folderSelectList;
		view.folderSelectList = NcModernView.computed('rule folders', () => folders().map(option =>
			'' === option.id ? { ...option, name: t('RULE_CHOOSE_FOLDER') } : option), []);
		// opened by "Create rule" (js/create-rule.js), the button saves to the server at once; from
		// Settings → Filters it only adds the rule to the list, which has its own Save
		view.mvDirect = ko.observable(false);
		view.filter.subscribe(() => view.mvDirect(false));
		view.mvSaveText = NcModernView.computed('rule save text',
			() => rl.i18n(view.mvDirect() ? 'GLOBAL/SAVE' : 'GLOBAL/DONE'), '');
		// js/create-rule.js fills this window in; ko.dataFor() on the dialog finds nothing, as Knoin
		// binds it with explicit bindings
		NcModernView.rulePopup = view;
		wrapClose(view);
		wrapSave(view);
	});

	/*
	 * Settings → Filters shows this window's content in the page (js/rules-page.js): it sets
	 * view.mvInline, and core's close (Cancel, and saveFilter once the rule is valid) then goes back
	 * to the list instead. view.mvCloseDialog closes the empty dialog itself.
	 */
	const wrapClose = view => {
		const close = view.close;
		view.mvInline = null;
		view.mvClosed = false;
		// Knoin closes the <dialog> itself only when its fade-out ends, and adds "animate" a frame
		// after opening; closed in the same moment, it would stay open (and modal) with nothing in it
		view.mvCloseDialog = () => {
			const dialog = view.viewModelDom;
			close();
			dialog?.open && dialog.close();
			requestAnimationFrame(() => requestAnimationFrame(() => dialog?.classList.remove('animate')));
		};
		// the content the page borrows; back into the dialog whenever it opens as one
		const beforeShow = view.beforeShow;
		view.beforeShow = function(...args) {
			const dialog = view.viewModelDom;
			view.mvParts || (view.mvParts = [...dialog.childNodes]);
			if (view.mvParts[0]?.parentNode !== dialog) {
				dialog.append(...view.mvParts);
				// the page it was in goes back to its list
				const inline = view.mvInline;
				view.mvInline = null;
				inline?.();
			}
			return beforeShow.apply(this, args);
		};
		view.close = () => {
			const inline = view.mvInline;
			view.mvClosed = true;
			inline ? (view.mvInline = null, inline()) : close();
		};
	};

	// which steps are complete, for the ticks: as core's verify() would see them
	const NO_VALUE = ['None', 'Discard'];
	const stepsDone = view => {
		const filter = () => view.filter();
		view.mvStep1Done = NcModernView.computed('rule step 1', () => !!filter()?.name().trim(), false);
		view.mvStep2Done = NcModernView.computed('rule step 2', () => {
			const conditions = filter()?.conditions() || [];
			return 0 < conditions.length && conditions.every(condition => !!String(condition.value()).trim()
				&& ('Header' !== condition.field() || !!String(condition.valueSecond()).trim()));
		}, false);
		view.mvStep3Done = NcModernView.computed('rule step 3', () => {
			const type = filter()?.actionType();
			return !!type && (NO_VALUE.includes(type)
				|| !!String('MoveTo' === type ? view.selectedFolderValue() : filter().actionValue()).trim());
		}, false);
	};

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
			view.mvClosed = false;
			try {
				save.apply(this, args);
			} catch (error) {
				console.error('[modern-view] rule save:', error);
				view.mvProblem(t('RULE_NOT_SAVED'));
				return;
			}
			// core closes the window only when the rule is valid
			view.mvClosed || view.mvProblem(problemOf(view.filter()));
		};
	};

})(window.rl);
