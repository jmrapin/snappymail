/**
 * Nextcloud Modern View: a small "Automatic replies are on" line over the mail list while replies go
 * out, and only then: not before a time period starts (css/auto-reply.css). The settings page
 * (js/auto-reply.js) keeps NcModernView.autoReply up to date; at page load it comes with the page
 * (index.php, FilterAppDataPluginSection).
 *
 * Core's MailMessageList template is patched before it is bound, as in js/filter-menu.js.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		saved = rl.pluginSettingsGet('nextcloud-modern-view', 'autoReply'),
		state = ko.observable(saved && 'object' === typeof saved ? saved : {}),
		// minutes are enough: the banner checks the start and end of a time period once a minute
		now = ko.observable(Date.now()),
		template = document.getElementById('MailMessageList')?.content,
		// above the scrolling part, so the line stays in view, and above the search line that
		// js/filter-menu.js moved there
		list = template?.querySelector('.messageList > .listSearchDesc, .messageList > .b-content');

	// times are kept in UTC to the minute ("2026-12-24T07:00")
	const utcTime = text => text ? Date.parse(text + 'Z') : NaN;

	// 'on' while replies go out, 'later' when a time period has yet to start, '' otherwise
	const phase = reply => !reply?.on ? ''
		: !reply.period ? 'on'
			: utcTime(reply.end) <= now() ? ''
				: utcTime(reply.start) > now() ? 'later' : 'on';

	const when = text => new Date(utcTime(text)).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

	NcModernView.autoReply = { state, phase, utcTime, when };

	if (!list) {
		return;
	}

	list.before(Element.fromHTML(`<div class="mv-away-bar" role="status" data-bind="visible: mvAwayOn">
		<i class="mi mi-reply"></i><span data-bind="text: mvAwayText"></span>
	</div>`));

	setInterval(() => now(Date.now()), 60000);

	NcModernView.onView('MailMessageList', view => {
		view.mvAwayOn = NcModernView.computed('auto reply on', () => 'on' === phase(state()), false);
		view.mvAwayText = NcModernView.t('AWAY_ON');
	});

})(window.rl);
