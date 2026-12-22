/**
 * Nextcloud Modern View: NcModernView.createRule({ name, from, to, subject, text }), used by
 * "Create rule" in Advanced search (js/advanced-search.js) and ☰ → Create rule… on an open message.
 *
 * The rule is one of core's filters: core's rule window (PopupsFilter, laid out by
 * templates/PopupsFilter.html) opens filled in, and Save writes the "rainloop.user" script at once,
 * as Settings → Filters → Save would. That needs core's sieve.js, which Settings → Filters loads on
 * demand. window.Sieve only exposes the script popup class, so the rule window and its FilterModel
 * come from its addFilter (called with the script model as "this", as core does; the window's view
 * is NcModernView.rulePopup from js/filters.js), and saving reuses
 * its saveScript with a stand-in for the popup's observables. The server puts the automatic replies
 * block back into the script on save (auto-reply.php).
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
			+ '# RAINLOOP:SIEVE\r\n\r\n',
		// search field → condition: [field, type, Sieve extension needed]
		CONDITIONS = {
			from: ['From', 'Contains'],
			to: ['Recipient', 'Contains'],
			subject: ['Subject', 'Contains'],
			text: ['Body', 'Text', 'body']
		};

	let toast, pending;

	const say = (text, ms = 8000) => (toast || (toast = NcModernView.toast())).show(text, ms);

	const loadSieve = () => window.Sieve ? Promise.resolve(window.Sieve)
		: rl.loadScript(rl.settings.get('StaticLibsJs').replace('/libs.', '/sieve.')).then(() => window.Sieve);

	// core's list of scripts, fresh from the server
	const loadScripts = Sieve => new Promise((resolve, reject) => {
		const sub = Sieve.loading.subscribe(busy => {
			if (!busy) {
				sub.dispose();
				Sieve.serverError() ? reject(new Error(Sieve.serverErrorDesc())) : resolve(Sieve.scripts());
			}
		});
		Sieve.loading() || Sieve.updateList();
	});

	const request = (action, params) => new Promise((resolve, reject) =>
		rl.app.Remote.request(action, (error, data) => error
			? reject(new Error(data?.messageAdditional || String(error)))
			: resolve(data), params));

	// the script that holds the rules, made on the server the first time
	const rulesScript = async Sieve => {
		let script = (await loadScripts(Sieve)).find(item => item.allowFilters());
		if (!script) {
			await request('FiltersScriptSave', { name: SCRIPT, active: false, body: EMPTY_SCRIPT });
			script = (await loadScripts(Sieve)).find(item => item.allowFilters());
		}
		if (!script) {
			throw new Error(t('RULE_NO_SCRIPT'));
		}
		return script;
	};

	const fill = (filter, rule, capa) => {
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

	const save = (Sieve, script) => new Promise((resolve, reject) => {
		const popup = {
			script: () => script,
			saving: ko.observable(false),
			saveError: ko.observable(false),
			errorText: ko.observable('')
		};
		const sub = popup.saving.subscribe(busy => {
			if (!busy) {
				sub.dispose();
				popup.saveError() ? reject(new Error(popup.errorText())) : resolve();
			}
		});
		Sieve.ScriptView.prototype.saveScript.call(popup);
		// saveScript stops before the request when the script doesn't parse
		popup.saving() || (sub.dispose(), popup.errorText() ? reject(new Error(popup.errorText())) : resolve());
	});

	// rules only run while their script is the active one
	const afterSave = (Sieve, script) => {
		const active = Sieve.scripts().find(item => item.active());
		if (!active) {
			Sieve.setActiveScript(script.name());
		}
		active && active !== script
			? say(t('RULE_INACTIVE', { NAME: active.name() }), 0)
			: say(t('RULE_SAVED'));
	};

	const open = async rule => {
		const Sieve = await loadSieve();
		Sieve.folderList || (Sieve.folderList = rl.app.folderList);
		const script = await rulesScript(Sieve);

		pending?.dispose();
		// core's window pushes the new rule into the script on Save
		pending = script.filters.subscribe(() => {
			pending.dispose();
			pending = null;
			save(Sieve, script).then(() => afterSave(Sieve, script))
				.catch(error => say(t('RULE_NOT_SAVED') + (error?.message ? ` (${error.message})` : ''), 0));
		});
		Sieve.ScriptView.prototype.addFilter.call(script);
		// js/filters.js keeps the window's view; core set its new filter in beforeShow
		const view = NcModernView.rulePopup;
		if (!view?.filter()) {
			throw new Error(t('RULE_NO_SCRIPT'));
		}
		view.mvDirect(true);
		fill(view.filter(), rule, Sieve.capa());
	};

	// the mail server takes rules (Sieve)
	NcModernView.canRule = () => !!rl.settings.get('Capa')?.Sieve;

	NcModernView.createRule = rule => {
		if (!NcModernView.canRule()) {
			say(t('RULE_UNAVAILABLE'));
			return;
		}
		open(rule || {}).catch(error => {
			console.error('[modern-view] create rule:', error);
			say(t('RULE_NOT_SAVED') + (error?.message ? ` (${error.message})` : ''), 0);
		});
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
