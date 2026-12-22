/**
 * Nextcloud Modern View: NcModernView.sieve, core's Sieve code (sieve.js, window.Sieve) for the
 * rules page (js/rules-page.js), the Sieve scripts tab (js/sieve-scripts.js) and Create rule
 * (js/create-rule.js).
 *
 * Core loads sieve.js only when Settings → Filters is built. window.Sieve exposes the script popup
 * class, the scripts and their loading state, not the models: new rules come from the popup's
 * addFilter and saving reuses its saveScript, both called with stand-ins for "this" as core's
 * handlers expect (Sieve/View/Script.js).
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		SCRIPT = 'rainloop.user',
		// core's header, so its parser reads the rules back (Sieve/Model/Script.js)
		EMPTY_SCRIPT = '# This is SnappyMail sieve script.\r\n# Please don\'t change anything here.\r\n'
			+ '# RAINLOOP:SIEVE\r\n\r\n';

	let loading;

	/*
	 * Core's Settings → Filters calls rl.loadScript for sieve.js each time it is built, and
	 * rl.loadScript adds a <script> every time. A second run would replace window.Sieve (and build
	 * a second script popup), so sieve.js is loaded once, by whichever asks first.
	 * Its URL carries the app version only, and the server lets browsers keep static files for six
	 * months without asking again: after a fork fix in dev/Sieve, raise SIEVE_REV so browsers fetch
	 * the new file (the query part doesn't change which file the server sends).
	 */
	const SIEVE_REV = 'a18c33876';
	const loadScript = rl.loadScript;
	if (loadScript && !loadScript.mvWrapped) {
		const once = new Map();
		rl.loadScript = (src, integrity) => {
			if (!String(src).includes('/sieve.')) {
				return loadScript(src, integrity);
			}
			src += (String(src).includes('?') ? '&' : '?') + 'mvs=' + SIEVE_REV;
			once.has(src) || once.set(src, loadScript(src, integrity).catch(error => {
				once.delete(src);
				throw error;
			}));
			return once.get(src);
		};
		rl.loadScript.mvWrapped = true;
	}

	const load = () => loading || (loading = (window.Sieve ? Promise.resolve()
		: rl.loadScript(rl.settings.get('StaticLibsJs').replace('/libs.', '/sieve.'))).then(() => {
		// the rule window lists folders from it; core sets it in Settings → Filters
		window.Sieve.folderList || (window.Sieve.folderList = rl.app.folderList);
		return window.Sieve;
	}));

	// resolves once core's list of scripts is loaded and not being reloaded
	const ready = () => load().then(Sieve => new Promise((resolve, reject) => {
		const check = () => {
			if (Sieve.loading()) {
				return false;
			}
			Sieve.serverError() ? reject(new Error(Sieve.serverErrorDesc())) : resolve(Sieve);
			return true;
		};
		if (!check()) {
			const sub = Sieve.loading.subscribe(() => check() && sub.dispose());
		}
	}));

	const reload = () => load().then(Sieve => (Sieve.loading() || Sieve.updateList(), ready()));

	const request = (action, params) => new Promise((resolve, reject) =>
		rl.app.Remote.request(action, (error, data) => error
			? reject(new Error(data?.messageAdditional || String(error)))
			: resolve(data), params));

	const rulesScriptOf = Sieve => Sieve.scripts().find(script => script.allowFilters()) || null;

	// the script that holds the rules, made on the server the first time
	const rulesScript = async () => {
		let Sieve = await ready();
		if (!Sieve.capa().length) {
			Sieve = await reload();
		}
		if (!rulesScriptOf(Sieve)) {
			await request('FiltersScriptSave', { name: SCRIPT, active: false, body: EMPTY_SCRIPT });
			Sieve = await reload();
		}
		const script = rulesScriptOf(Sieve);
		if (!script) {
			throw new Error(t('RULE_NO_SCRIPT'));
		}
		return script;
	};

	// core's saveScript with a stand-in for its popup
	const save = script => load().then(Sieve => new Promise((resolve, reject) => {
		const popup = {
			script: () => script,
			saving: ko.observable(false),
			saveError: ko.observable(false),
			errorText: ko.observable('')
		};
		const done = () => popup.saveError() || popup.errorText()
			? reject(new Error(popup.errorText() || t('RULE_NOT_SAVED')))
			: resolve();
		const sub = popup.saving.subscribe(busy => busy || (sub.dispose(), done()));
		Sieve.ScriptView.prototype.saveScript.call(popup);
		// saveScript stops before the request when the script doesn't parse
		popup.saving() || (sub.dispose(), done());
	}));

	// rules only run while their script is the active one; '' or the name of the other one
	const activate = script => load().then(Sieve => {
		const active = Sieve.scripts().find(item => item.active());
		active || Sieve.setActiveScript(script.name());
		return active && active.name() !== script.name() ? active.name() : '';
	});

	// opens core's rule window for a new rule of the script
	const newRule = script => load().then(Sieve => {
		Sieve.ScriptView.prototype.addFilter.call(script);
		return NcModernView.rulePopup;
	});

	const editRule = (script, filter) => load().then(Sieve => {
		Sieve.ScriptView.prototype.editFilter.call({ script: () => script }, filter);
		return NcModernView.rulePopup;
	});

	NcModernView.sieve = { load, ready, reload, rulesScript, rulesScriptOf, save, activate, newRule, editRule };

})(window.rl);
