/**
 * Nextcloud Modern View: message header helpers.
 * Runs first among the MailMessageView hooks: mvT is used by the other files and the template.
 */
(rl => {
	if (!rl) {
		return;
	}

	NcModernView.onView('MailMessageView', view => {
		const from = () => view.message()?.from?.[0];

		// Translate from the template: globals like rl are not reachable inside bindings
		view.mvT = (key, values) => rl.i18n(key, values);

		view.mvFromName = NcModernView.computed('mvFromName', () => from()?.name || from()?.email || '', '');
		// the user's default action is "Reply all" (core setting): it then comes first
		view.mvReplyAllFirst = NcModernView.computed('mvReplyAllFirst', () => 2 == view.msgDefaultAction?.(), false);
		view.mvOpenInWindow = () => (view.message()?.popupMessage(), false);
		view.mvFromAddr = NcModernView.computed('mvFromAddr',
			() => from()?.name && from()?.email ? '<' + from().email + '>' : '', '');

		// Tag options for the ☰ menu. Core's message.tagOptions() reads
		// FolderUserStore.currentFolder().optionalTags() without a null check, which can throw while
		// switching folders; a throw there surfaced as "Request failed" on the message list.
		view.mvTagOptions = NcModernView.computed('mvTagOptions', () =>
			view.tagsAllowed() ? NcModernView.menuTags(view.message()?.tagOptions() || [], tag => tag.checked) : [], []);
	});

})(window.rl);
