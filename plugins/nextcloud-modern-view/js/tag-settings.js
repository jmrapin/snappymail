/**
 * Nextcloud Modern View: Settings → Tags (templates/SettingsMvTags.html, css/tag-settings.css).
 *
 * Colours and "show in menu" are the user's own settings (js/tag-prefs.js). The built-in tags
 * (Important, Work, …) have only those; they can't be renamed or deleted. Renaming or deleting any other tag changes the messages that have it, in every
 * folder (tag-manage.php), so that asks first and says how many. The mail server never forgets a
 * name, so a renamed or deleted tag is also hidden, or the Tags menu would go on offering it.
 */
(rl => {
	if (!rl) {
		return;
	}

	const
		BUILT_IN = ['$label1', '$label2', '$label3', '$label4', '$label5'],
		CHANGE_MS = 600000,
		t = (key, values) => NcModernView.t(key, values),
		key = tag => tag.toLowerCase(),
		prefs = NcModernView.tagPrefs,
		label = tag => NcModernView.tagLabel(tag),
		// handlers for click bindings: run fn, never follow the link
		handler = (name, fn) => {
			const safeFn = NcModernView.safe(name, fn);
			return (...args) => (safeFn(...args), false);
		};

	const allFolders = (list = rl.app.folderList?.()) =>
		(list || []).flatMap(folder => [folder, ...allFolders(folder.subFolders?.())]);

	// core's own rule for which keywords are tags ($junk, sent, … are not), through a spare folder
	// model because the function itself is not reachable from a plugin
	const onlyTags = names => {
		const Folder = rl.app.folderList?.()[0]?.constructor, spare = Folder && new Folder();
		if (!spare?.optionalTags) {
			return names;
		}
		spare.permanentFlags(names);
		return [...spare.optionalTags()];
	};

	const countText = row => {
		const n = row.count();
		return null === n ? '…' : (n
			? t(1 < n ? 'TAG_COUNT_N' : 'TAG_COUNT_ONE', { N: n.toLocaleString() })
			: t('TAG_COUNT_NONE'));
	};

	const newRow = (tag, count) => ({
		tag,
		// $label1-5 and $important: fixed keywords that every mail program shares
		builtIn: '$' === tag[0],
		count: ko.observable(count),
		picking: ko.observable(false),
		editing: ko.observable(false),
		draft: ko.observable('')
	});

	// the messages and folders already loaded here follow without waiting for the server
	const applyHere = (from, to) => {
		rl.app.messageList?.().forEach(msg => {
			if (msg.flags().includes(key(from))) {
				msg.flags.remove(key(from));
				to && !msg.flags().includes(key(to)) && msg.flags.push(key(to));
			}
		});
		allFolders().forEach(folder => {
			folder.etag = '';
			const known = folder.permanentFlags?.() || [];
			to && known.includes('\\*') && !known.some(flag => key(flag) === key(to)) && folder.permanentFlags.push(to);
		});
	};

	class MvTagsUserSettings {
		constructor() {
			this.rows = ko.observableArray();
			this.loading = ko.observable(false);
			this.busy = ko.observable(false);
			this.status = ko.observable('');
			this.partial = ko.observable(false);
			this.showAll = ko.observable(false);
			this.mvTexts();
			this.mvChoices();
			this.mvEditing();
		}

		// what the template shows
		mvTexts() {
			this.mvT = (name, values) => rl.i18n(name, values);
			this.label = row => label(row.tag);
			this.color = row => NcModernView.tagColor(row.tag);
			this.inMenu = row => !prefs.isHidden(row.tag);
			this.countText = countText;
			// hidden and on no message: renamed and deleted tags end up here
			const leftOver = row => prefs.isHidden(row.tag) && !row.count() && !row.builtIn;
			this.visibleRows = NcModernView.computed('tags shown',
				() => this.rows().filter(row => this.showAll() || !leftOver(row)), []);
			this.leftOvers = NcModernView.computed('tags left over', () => this.rows().filter(leftOver).length, 0);
			this.leftOversText = NcModernView.computed('tags left over text', () => this.showAll()
				? t('TAGS_HIDE_UNUSED') : t('TAGS_SHOW_UNUSED', { N: this.leftOvers() }), '');
			this.toggleAll = handler('tags show all', () => this.showAll(!this.showAll()));
		}

		// the user's own settings: colour and "show in menu"
		mvChoices() {
			this.swatches = row => prefs.COLORS.map(name => ({
				css: 'mv-tag-' + name + (prefs.color(row.tag) === name ? ' mv-on' : ''),
				title: t('TAG_COLOR_' + name.toUpperCase()),
				pick: handler('tag colour', () => {
					prefs.change(p => p.colors[key(row.tag)] = name);
					row.picking(false);
				})
			}));
			this.togglePicker = handler('tag colours', row => {
				const open = !row.picking();
				this.rows().forEach(other => other.picking(false));
				row.picking(open);
			});
			this.toggleMenu = handler('tag in menu', row => prefs.change(p => {
				p.hidden = p.hidden.filter(flag => flag !== key(row.tag));
				this.inMenu(row) && p.hidden.push(key(row.tag));
			}));
		}

		// name and delete
		mvEditing() {
			this.edit = handler('tag edit', row => {
				if (row.builtIn) {
					return;
				}
				this.rows().forEach(other => other.editing(false));
				row.draft(label(row.tag));
				row.editing(true);
				const input = this.viewModelDom?.querySelector('.mv-tagset-name input:not([hidden])');
				input?.focus();
				input?.select();
			});
			this.cancelEdit = handler('tag cancel', row => row.editing(false));
			this.saveEdit = handler('tag rename', () => {
				// knockout gives a submit handler the form, not the row
				const row = this.rows().find(item => item.editing());
				row && this.rename(row);
			});
			this.editKey = (row, event) => {
				if ('Escape' === event.key) {
					event.stopPropagation();
					row.editing(false);
				}
				return true;
			};
			this.askDelete = handler('tag delete', row => row.builtIn || this.ask(
				t('TAG_DELETE_ASK', { TAG: label(row.tag) }), row, 'GLOBAL/DELETE', () => this.change(row, '')));
		}

		onShow() {
			this.status('');
			this.load();
		}

		load() {
			if (this.loading()) {
				return;
			}
			this.loading(true);
			this.rows().length || this.rows(BUILT_IN.map(tag => newRow(tag, null)));
			rl.pluginRemoteRequest(NcModernView.safe('tags', (error, data) => {
				this.loading(false);
				const found = error ? null : data?.Result?.tags;
				if (!Array.isArray(found)) {
					this.status(t('TAGS_LOAD_FAILED'));
					return;
				}
				this.partial(!!data.Result.partial);
				const counts = new Map(found.map(item => [key(item.name), item.count])),
					own = onlyTags(found.map(item => item.name)).filter(tag => !BUILT_IN.includes(key(tag)));
				own.sort((a, b) => label(a).localeCompare(label(b)));
				this.rows([...BUILT_IN, ...own].map(tag => newRow(tag, counts.get(key(tag)) || 0)));
			}), 'NcmvTags', {}, 120000);
		}

		rename(row) {
			const name = row.draft().replace(/\s+/g, ' ').trim(), old = key(row.tag);
			if (!name || name === label(row.tag)) {
				row.editing(false);
				return;
			}
			const same = this.rows().find(other => other !== row && key(label(other.tag)) === key(name));
			// on the server another case is the same tag, so only the name shown here changes
			if (key(name) === old) {
				if (same) {
					alert(t('TAG_NAME_USED', { TAG: name }));
					return;
				}
				prefs.change(p => p.names[old] = name);
				row.editing(false);
				return;
			}
			const to = same ? same.tag : name.replace(/ /g, '_');
			if (/[(){%*"\\\]]/.test(to) || 50 < to.length || !onlyTags([to]).length) {
				alert(t('TAG_NAME_INVALID'));
				return;
			}
			this.ask(t(same ? 'TAG_MERGE_ASK' : 'TAG_RENAME_ASK', { TAG: label(row.tag), NEW: same ? label(to) : to }),
				row, 'MODERN_VIEW/TAG_RENAME', () => this.change(row, to, !!same));
		}

		ask(title, row, button, yes) {
			const n = row.count(), esc = NcModernView.esc;
			// core binds the question with html:
			rl.app.ask.showModal([
				`<div class="mv-ask-title">${esc(title)}</div><div class="mv-ask-text">${esc(n
					? t(1 < n ? 'TAG_CHANGES_N' : 'TAG_CHANGES_ONE', { N: n.toLocaleString() })
					: t('TAG_CHANGES_NONE'))}</div>`,
				NcModernView.safe('tag change', yes), null, true, 0, button
			]);
		}

		change(row, to, merge) {
			if (this.busy()) {
				return;
			}
			const from = row.tag, color = prefs.color(from), oldLabel = label(from);
			this.busy(true);
			this.status(t('TAG_WORKING'));
			rl.pluginRemoteRequest(NcModernView.safe('tag changed', (error, data) => {
				this.busy(false);
				const result = error ? null : data?.Result;
				if (!result || result.failed) {
					this.status(t('TAG_CHANGE_FAILED', { TAG: oldLabel }));
				} else {
					this.status(t(to ? 'TAG_RENAMED' : 'TAG_DELETED',
						{ TAG: oldLabel, NEW: to && label(to), N: result.messages.toLocaleString() }));
					prefs.change(p => {
						delete p.names[key(from)];
						p.hidden = p.hidden.filter(flag => flag !== key(to)).concat(key(from));
						to && !merge && (p.colors[key(to)] = color);
					});
					applyHere(from, to);
				}
				this.load();
			}), 'NcmvTagChange', { tag: from, to }, CHANGE_MS);
		}
	}

	rl.addSettingsViewModel(MvTagsUserSettings, 'SettingsMvTags', 'MODERN_VIEW/TAGS', 'tags');

})(window.rl);
