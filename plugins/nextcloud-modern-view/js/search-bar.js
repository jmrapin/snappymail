/**
 * Nextcloud Modern View: the search box over the mail list, as in Outlook: one rounded field with
 * a magnifier, without core's ▼ button for advanced search, which moves into the filter menu
 * (js/filter-menu.js). Styles: css/search-bar.css.
 *
 * Core's MailMessageList template is patched before it is bound, as in js/filter-menu.js.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		template = document.getElementById('MailMessageList')?.content,
		field = template?.querySelector('.second-toolbar .search-input-wrp');

	if (field) {
		field.prepend(Element.fromHTML('<i class="mi mi-search mv-search-icon"></i>'));
		template.querySelector('.second-toolbar .buttonMoreSearch')?.remove();
	}

})(window.rl);
