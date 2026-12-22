/**
 * Nextcloud Modern View: Settings → Automatic replies (templates/SettingsMvAutoReply.html,
 * css/auto-reply.css), like Outlook's: on or off, an optional time period, the message, and
 * whether people outside the user's own domain get it too.
 *
 * The mail server sends the replies (a Sieve "vacation" block, auto-reply.php), so they also go
 * out with the Email app closed. Times are typed in the computer's time zone and kept in UTC.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		away = NcModernView.autoReply,
		HOUR = 3600000,
		DAY = 24 * HOUR,
		// handlers for click bindings: run fn, never follow the link
		handler = (name, fn) => {
			const safeFn = NcModernView.safe(name, fn);
			return (...args) => (safeFn(...args), false);
		},
		two = n => String(n).padStart(2, '0');

	// "2026-12-24T07:00" (UTC) ↔ "2026-12-24T18:00", what a datetime-local input shows here
	const toLocal = utc => {
		const d = new Date(away.utcTime(utc));
		return isNaN(d) ? '' : `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${
			two(d.getHours())}:${two(d.getMinutes())}`;
	};
	const toUtc = local => {
		const d = new Date(local);
		return local && !isNaN(d) ? d.toISOString().slice(0, 16) : '';
	};
	const nextHour = () => Math.ceil(Date.now() / HOUR) * HOUR;
	const localAt = ms => toLocal(new Date(ms).toISOString().slice(0, 16));

	class MvAutoReplyUserSettings {
		constructor() {
			this.mvT = (name, values) => rl.i18n(name, values);
			this.loading = ko.observable(false);
			this.saving = ko.observable(false);
			this.loaded = ko.observable(false);
			this.status = ko.observable('');
			this.canReply = ko.observable(true);
			this.canPeriod = ko.observable(true);
			this.other = ko.observable('');
			this.domain = ko.observable('');
			this.on = ko.observable(false);
			this.period = ko.observable(false);
			this.start = ko.observable('');
			this.end = ko.observable('');
			this.text = ko.observable('');
			this.outside = ko.observable(true);
			this.mvTexts();
			this.mvActions();
		}

		mvTexts() {
			this.outsideText = NcModernView.computed('auto reply outside',
				() => t('AWAY_OUTSIDE', { DOMAIN: this.domain() }), '');
			this.otherText = NcModernView.computed('auto reply other',
				() => t('AWAY_OTHER_SCRIPT', { NAME: this.other() }), '');
			this.textMissing = NcModernView.computed('auto reply text missing',
				() => this.on() && !this.text().trim(), false);
			this.periodWrong = NcModernView.computed('auto reply period',
				() => this.period() && !(toUtc(this.end()) > toUtc(this.start())), false);
			this.periodOver = NcModernView.computed('auto reply over', () => this.on() && this.period()
				&& !this.periodWrong() && away.utcTime(toUtc(this.end())) < Date.now(), false);
			this.formOff = NcModernView.computed('auto reply form off', () => !this.on() || !this.canReply(), true);
			this.unavailable = NcModernView.computed('auto reply unavailable',
				() => this.loaded() && !this.canReply(), false);
			this.busy = NcModernView.computed('auto reply busy', () => this.loading() || this.saving(), false);
		}

		mvActions() {
			this.toggle = handler('auto reply toggle', () => this.canReply() && this.on(!this.on()));
			this.save = handler('auto reply save', () => this.send(false));
			this.activate = handler('auto reply activate', () => this.send(true));
			this.discard = handler('auto reply discard', () => this.load());
			this.period.subscribe(on => {
				if (on && !this.start()) {
					const start = nextHour();
					this.start(localAt(start));
					this.end(localAt(start + DAY));
				}
			});
		}

		onShow() {
			this.load();
		}

		load() {
			if (this.loading()) {
				return;
			}
			this.loading(true);
			this.status('');
			rl.pluginRemoteRequest(NcModernView.safe('auto reply', (error, data) => {
				this.loading(false);
				const result = error ? null : data?.Result;
				result?.reply ? this.show(result) : this.status(t('AWAY_LOAD_FAILED'));
			}), 'NcmvAutoReply', {});
		}

		show(result) {
			const reply = result.reply;
			this.canReply(!!result.canReply);
			this.canPeriod(!!result.canPeriod);
			this.other(result.other || '');
			this.domain(result.domain || '');
			this.start(toLocal(reply.start));
			this.end(toLocal(reply.end));
			this.period(!!reply.period && !!result.canPeriod);
			this.text(reply.text || '');
			this.outside(false !== reply.outside);
			this.on(!!reply.on);
			this.loaded(true);
			away.state(reply);
		}

		send(activate) {
			if (this.saving() || this.textMissing() || this.periodWrong()) {
				this.status(this.textMissing() ? t('AWAY_TEXT_MISSING') : this.periodWrong() ? t('AWAY_PERIOD_WRONG') : '');
				return;
			}
			this.saving(true);
			this.status('');
			const reply = {
				on: this.on(),
				period: this.period(),
				start: this.period() ? toUtc(this.start()) : '',
				end: this.period() ? toUtc(this.end()) : '',
				text: this.text(),
				outside: this.outside()
			};
			rl.pluginRemoteRequest(NcModernView.safe('auto reply saved', (error, data) => {
				this.saving(false);
				const result = error ? null : data?.Result;
				if (result?.reply) {
					this.show(result);
					const saved = { on: 'AWAY_SAVED_ON', later: 'AWAY_SAVED_LATER' }[away.phase(result.reply)]
						|| (result.reply.on ? 'AWAY_PERIOD_OVER' : 'AWAY_SAVED_OFF');
					this.status(t(saved, { START: away.when(result.reply.start) }));
				} else {
					this.status(t('AWAY_NOT_SAVED'));
				}
			}), 'NcmvAutoReply', { save: 1, activate: activate ? 1 : 0, reply });
		}
	}

	rl.addSettingsViewModel(MvAutoReplyUserSettings, 'SettingsMvAutoReply', 'MODERN_VIEW/AWAY', 'autoreply');

})(window.rl);
