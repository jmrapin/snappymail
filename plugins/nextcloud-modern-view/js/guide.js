/**
 * Nextcloud Modern View: the "What's new" and "User guide" window (templates/PopupsNcmvGuide.html,
 * css/guide.css; what it says: js/guide-content.js and langs/en.json).
 *
 * It opens by itself once, a moment after the mailbox shows, when there is a release the user hasn't
 * seen, and then only with the releases they haven't seen. Both entries in the account menu (top
 * right) open it again, with everything. "Seen" (the date of the newest release shown) is kept with
 * the mail account on the server (guide.php), so it opens once per user, not once per browser.
 * When the server can't be asked, it doesn't open by itself. The popup class is core's (rl.pluginPopupView), as in
 * the send-later plugin; the account menu template is patched before it is bound, as in js/account.js.
 */
(rl => {
	if (!rl) {
		return;
	}

	const AUTO_DELAY_MS = 1500,
		t = key => NcModernView.t(key),
		safe = NcModernView.safe,
		content = NcModernView.guideContent,
		latest = content.releases[0]?.date || '';

	// answers the date kept on the server, after saving "seen" when given; null when it failed
	const askSeen = (seen, done) => rl.pluginRemoteRequest(safe('guide seen', (error, data) =>
		done?.(error || 'string' !== typeof data?.Result?.seen ? null : data.Result.seen)),
		'NcmvGuideSeen', seen ? { seen } : {});

	const topicOn = key => {
		const needs = content.topics.find(topic => topic.key === key)?.needs;
		return !needs || undefined !== rl.pluginSettingsGet(needs[0], needs[1]);
	};

	// after: only the releases newer than that date ('' for all)
	const releases = after => {
		const when = new Intl.DateTimeFormat(document.documentElement.lang || undefined,
			{ day: 'numeric', month: 'long', year: 'numeric' });
		return content.releases.filter(release => release.date > after).map(release => ({
			when: when.format(new Date(release.date.slice(0, 10) + 'T12:00:00')),
			items: release.items.filter(([topic]) => !topic || topicOn(topic)).map(([topic, news]) => ({
				topic,
				icon: 'mi mi-' + (content.topics.find(item => item.key === topic)?.icon || 'notifications'),
				title: t('GUIDE_' + (topic || 'SELF')),
				text: t('GUIDE_NEW_' + news)
			}))
		})).filter(release => release.items.length);
	};

	const topics = () => content.topics.filter(topic => topicOn(topic.key)).map(topic => ({
		key: topic.key,
		id: 'mv-guide-' + topic.key,
		icon: 'mi mi-' + topic.icon,
		title: t('GUIDE_' + topic.key),
		steps: t('GUIDE_' + topic.key + '_HOW').split('\n')
	}));

	class NcmvGuidePopupView extends rl.pluginPopupView {
		constructor() {
			super('NcmvGuide');
			this.tab = ko.observable('new');
			this.releases = ko.observableArray([]);
			this.topics = ko.observableArray([]);
			this.txt = {
				title: t('GUIDE_TITLE'), news: t('GUIDE_TAB_NEW'), help: t('GUIDE_TAB_HELP'),
				how: t('GUIDE_HOW'), ok: t('GUIDE_OK'), more: t('GUIDE_MORE_HELP')
			};
			this.showNew = () => this.tab('new');
			this.showHelp = () => this.tab('help');
			this.openTopic = safe('guide topic', item => this.goTo(item.topic));
		}

		isNew() {
			return 'new' === this.tab();
		}

		isHelp() {
			return 'help' === this.tab();
		}

		onShow(tab, topic, after) {
			this.releases(releases(after || ''));
			this.topics(topics());
			this.tab(tab || 'new');
			askSeen(latest);
			topic && this.goTo(topic);
		}

		// the guide's tab with that topic opened and in view
		goTo(topic) {
			this.tab('help');
			const details = this.viewModelDom?.querySelector('#mv-guide-' + topic);
			if (details) {
				details.open = true;
				setTimeout(() => details.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
			}
		}
	}

	const open = safe('guide open', (tab, after) => NcmvGuidePopupView.showModal([tab, null, after]));

	const menu = document.getElementById('SystemDropDown')?.content
		.querySelector('[data-bind*="settingsHelp"]')?.closest('li');
	menu?.after(
		Element.fromHTML('<li role="presentation"><a href="#" tabindex="-1" data-bind="click: mvGuideHelp"'
			+ ' data-icon="📖" data-i18n="MODERN_VIEW/GUIDE_TAB_HELP"></a></li>'),
		Element.fromHTML('<li role="presentation"><a href="#" tabindex="-1" data-bind="click: mvGuideNew"'
			+ ' data-icon="✨" data-i18n="MODERN_VIEW/GUIDE_TAB_NEW"></a></li>')
	);
	NcModernView.onView('SystemDropDown', view => {
		view.mvGuideNew = () => open('new');
		view.mvGuideHelp = () => open('help');
	});

	let checked = false;
	NcModernView.onBuild('MailMessageList', () => {
		if (!checked) {
			checked = true;
			latest && askSeen('', seen => null !== seen && seen < latest
				&& setTimeout(() => open('new', seen), AUTO_DELAY_MS));
		}
	});

})(window.rl);
