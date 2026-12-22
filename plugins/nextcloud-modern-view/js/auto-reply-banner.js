/**
 * Nextcloud Modern View: "Automatic replies are on · Turn off" over the mail list, as in Outlook
 * (css/auto-reply.css). The settings page (js/auto-reply.js) keeps NcModernView.autoReply up to
 * date; at page load it comes with the page (index.php, FilterAppDataPluginSection).
 *
 * Core's MailMessageList template is patched before it is bound, as in js/filter-menu.js.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		t = (key, values) => NcModernView.t(key, values),
		saved = rl.pluginSettingsGet('nextcloud-modern-view', 'autoReply'),
		state = ko.observable(saved && 'object' === typeof saved ? saved : {}),
		// minutes are enough: the banner checks the end of a time period once a minute
		now = ko.observable(Date.now()),
		template = document.getElementById('MailMessageList')?.content,
		desc = template?.querySelector('.listSearchDesc');

	// times are kept in UTC to the minute ("2026-12-24T07:00")
	const utcTime = text => text ? Date.parse(text + 'Z') : NaN;

	// on, and inside its time period if it has one
	const sending = reply => !!reply?.on && (!reply.period || utcTime(reply.end) > now());

	NcModernView.autoReply = { state, sending, utcTime };

	if (!desc) {
		return;
	}

	desc.before(Element.fromHTML(`<div class="mv-away-bar" role="status" data-bind="visible: mvAwayOn">
		<i class="mi mi-reply"></i><span data-bind="text: mvAwayText"></span>
		<a href="#" data-bind="click: mvAwayOff, text: mvAwayOffText, css: { 'mv-busy': mvAwayBusy }"></a>
	</div>`));

	setInterval(() => now(Date.now()), 60000);

	NcModernView.onView('MailMessageList', view => {
		view.mvAwayBusy = ko.observable(false);
		view.mvAwayOn = NcModernView.computed('auto reply on', () => sending(state()), false);
		view.mvAwayText = NcModernView.computed('auto reply text', () => {
			const reply = state(), end = reply?.period && new Date(utcTime(reply.end));
			return end
				? t('AWAY_ON_UNTIL', { END: end.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) })
				: t('AWAY_ON');
		}, '');
		view.mvAwayOffText = t('AWAY_TURN_OFF');
		view.mvAwayOff = NcModernView.safe('auto reply off', () => {
			if (view.mvAwayBusy()) {
				return false;
			}
			view.mvAwayBusy(true);
			rl.pluginRemoteRequest(NcModernView.safe('auto reply off done', (error, data) => {
				view.mvAwayBusy(false);
				const reply = error ? null : data?.Result?.reply;
				reply ? state(reply) : alert(t('AWAY_NOT_SAVED'));
			}), 'NcmvAutoReply', { off: 1 });
			return false;
		}, false);
	});

})(window.rl);
