/**
 * Nextcloud Modern View: Settings → Sieve scripts (templates/SettingsMvSieve.html, styles in
 * css/filters.css), what core shows in Settings → Filters: one card per Sieve script, the active
 * one, raw scripts. Settings → Filters is the rules page instead (js/rules-page.js).
 *
 * Works like core's Settings/User/Filters.js on window.Sieve (NcModernView.sieve loads it); a
 * script opens in core's script popup (templates/PopupsSieveScript.html).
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

	class MvSieveSettings {
		constructor() {
			this.scripts = ko.observableArray();
			this.loading = ko.observable(true);
			this.serverError = ko.observable(false);
			this.serverErrorDesc = ko.observable('');
			this.mvT = key => rl.i18n(key);
			this.mvNoneActive = NcModernView.computed('sieve none active',
				() => !this.scripts().some(script => script.active()), true);

			sieve.load().then(Sieve => {
				['scripts', 'loading', 'serverError', 'serverErrorDesc'].forEach(name => {
					this[name](Sieve[name]());
					Sieve[name].subscribe(value => this[name](value));
				});
				Sieve.loading() || Sieve.updateList();
			}).catch(error => console.error('[modern-view] sieve scripts:', error));

			const Sieve = () => window.Sieve;
			this.mvScriptName = script => script.allowFilters() ? t('FILTERS_MAIN') : script.name();
			this.mvScriptSub = script => {
				if (!script.allowFilters()) {
					return t('FILTERS_SIEVE_SCRIPT');
				}
				const n = script.filters().length;
				return 1 === n ? t('FILTERS_ONE_RULE') : t('FILTERS_N_RULES', { N: n });
			};
			this.mvEnable = handler('sieve enable', script => Sieve()?.setActiveScript(script.name()));
			this.mvDisableAll = handler('sieve disable', () => Sieve()?.setActiveScript(''));
			this.mvEdit = handler('sieve edit', script => Sieve()?.ScriptView.showModal([script]));
			this.mvAdd = handler('sieve add', () => Sieve()?.ScriptView.showModal());
			this.mvAskDelete = handler('sieve ask delete', script => script.askDelete(true));
			this.mvDelete = handler('sieve delete', script => Sieve()?.deleteScript(script));
		}

		onShow() {
			window.Sieve?.updateList();
		}
	}

	rl.settings.get('Capa')?.Sieve
		&& rl.addSettingsViewModel(MvSieveSettings, 'SettingsMvSieve', 'MODERN_VIEW/SIEVE_TAB', 'sieve');

})(window.rl);
