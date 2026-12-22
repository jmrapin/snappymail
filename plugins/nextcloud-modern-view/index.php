<?php

require_once __DIR__ . '/favorites.php';
require_once __DIR__ . '/quick-filter.php';
require_once __DIR__ . '/undo-move.php';
require_once __DIR__ . '/undo-send.php';
require_once __DIR__ . '/saved-replies.php';
require_once __DIR__ . '/send-later.php';
require_once __DIR__ . '/tag-manage.php';
require_once __DIR__ . '/guide.php';
require_once __DIR__ . '/auto-reply.php';

/**
 * Modern message view for SnappyMail in Nextcloud (fork-only plugin).
 *
 * Replaces the built-in MailMessageView template with a compact, Outlook/Gmail-like
 * reading pane and adds outline icons (Material Symbols). It only overrides templates and
 * adds JS/CSS, so SnappyMail's core files stay identical to upstream; disable the plugin
 * to get the standard layout back.
 *
 * Template overrides work because ServiceActions::compileTemplates() lets a plugin
 * template replace a built-in template with the same file name.
 *
 * Files are split per feature (see CLAUDE.md); js/util.js must load first and the
 * MailMessageView hooks run in the order the files are listed below.
 */
class NextcloudModernViewPlugin extends \RainLoop\Plugins\AbstractPlugin
{
	use NcmvFavorites;
	use NcmvQuickFilter;
	use NcmvUndoMove;
	use NcmvUndoSend;
	use NcmvSavedReplies;
	use NcmvSendLater;
	use NcmvTagManage;
	use NcmvGuide;
	use NcmvAutoReply;

	const
		NAME     = 'Nextcloud Modern View',
		AUTHOR   = 'jmrapin',
		URL      = 'https://github.com/jmrapin/snappymail',
		VERSION  = '0.19.0',
		RELEASE  = '2026-12-22',
		REQUIRED = '3.2.1',
		CATEGORY = 'General',
		LICENSE  = 'MIT',
		DESCRIPTION = 'Outlook-like mail view: one action bar with coloured icons, reply buttons in the message header, compact reading pane, readable dark mode and text size, sender verification shield, attachment cards, modern compose window with alignment buttons and saved replies with placeholders, narrow-window layouts, folder panel with favourites, tags and a folder menu, select all in a folder, coloured tag labels with their own settings page, tags on several messages, undo after moving, deleting or sending, scheduled sending with SnappyMail closed, attachment reminder, quick filters, text preview, hover buttons and date groups in the message list, settings pages in the same style, unsubscribe link, automatic replies sent by the mail server, rules made from a search or a message, What\'s new window and user guide';

	const
		CSS = ['symbols', 'sidebar', 'folders', 'folder-menu', 'folder-window', 'toolbar', 'messagelist-toolbar', 'account', 'header', 'header-actions', 'flag', 'tags', 'row-preview', 'row-actions', 'list-lines', 'list-groups', 'body-colors', 'shield', 'attachments', 'attachments-select', 'busy', 'toolbar-merge', 'overflow', 'move-menu', 'onebar', 'icon-colors', 'narrow', 'list-width', 'fullscreen', 'select-all', 'filter-menu', 'search-bar', 'advanced-search', 'delete-ask', 'toast', 'filters', 'rule-editor', 'rules-page', 'tag-settings', 'auto-reply', 'settings', 'settings-menu', 'compose', 'compose-fields', 'recipient-chips', 'compose-attachments', 'compose-suggest', 'saved-replies', 'send-later', 'editor-toolbar', 'editor-more', 'editor-colors', 'editor-images', 'guide'],
		JS  = ['util', 'attachments-common', 'shortcut-tips', 'header', 'flag', 'unsubscribe', 'body-focus', 'color', 'body-watch', 'body-colors', 'body-zoom', 'account', 'shield', 'attachments', 'attachments-layout', 'attachments-actions', 'quick-filters', 'filter-menu', 'search-bar', 'advanced-search', 'sieve-common', 'create-rule', 'messagelist-toolbar', 'busy', 'overflow', 'move-menu', 'select-all', 'delete-ask', 'ask', 'toast', 'undo', 'undo-send', 'tag-prefs', 'tags', 'tag-labels', 'row-preview', 'row-actions', 'list-groups', 'tag-settings', 'auto-reply-banner', 'auto-reply', 'rules-page', 'sieve-scripts', 'settings-look', 'sidebar', 'favorites', 'sidebar-tags', 'folder-menu', 'folder-window', 'onebar-model', 'onebar', 'narrow', 'filters', 'compose', 'compose-fields', 'attach-reminder', 'compose-attachments', 'compose-attachments-layout', 'editor-toolbar', 'editor-more', 'editor-align', 'editor-fixes', 'compose-close', 'editor-colors', 'editor-images', 'compose-suggest', 'saved-replies-text', 'reply-placeholders', 'saved-replies', 'send-later-password', 'send-later', 'guide-content', 'guide'];

	public function Init() : void
	{
		$this->UseLangs(true);
		foreach (static::CSS as $sName) {
			$this->addCss("css/{$sName}.css");
		}
		foreach (static::JS as $sName) {
			$this->addJs("js/{$sName}.js");
		}
		// Replaces the built-in template with the same name
		$this->addTemplate('templates/MailMessageView.html');
		// The single action bar (js/onebar.js)
		$this->addTemplate('templates/NcModernViewBar.html');
		// The folder panel (js/sidebar.js)
		$this->addTemplate('templates/MailFolderList.html');
		$this->addTemplate('templates/MailFolderListItem.html');
		$this->addJsonHook('NcmvFavorites', 'DoFavorites');
		// Rename or move a folder, new folder (js/folder-window.js)
		$this->addTemplate('templates/PopupsFolder.html');
		$this->addTemplate('templates/PopupsFolderCreate.html');
		// Settings → Filters and its two popups (js/filters.js)
		$this->addTemplate('templates/SettingsFilters.html');
		$this->addTemplate('templates/SettingsMvSieve.html');
		$this->addTemplate('templates/PopupsSieveScript.html');
		$this->addTemplate('templates/PopupsFilter.html');
		// What's new and the user guide (js/guide.js)
		$this->addTemplate('templates/PopupsNcmvGuide.html');
		// Advanced search (js/advanced-search.js)
		$this->addTemplate('templates/PopupsAdvancedSearch.html');
		$this->addJsonHook('NcmvGuideSeen', 'DoGuideSeen');
		// Settings → Tags (js/tag-settings.js, tag-manage.php)
		$this->addTemplate('templates/SettingsMvTags.html');
		$this->addJsonHook('NcmvTags', 'DoTags');
		$this->addJsonHook('NcmvTagChange', 'DoTagChange');
		$this->addJsonHook('NcmvTagSettings', 'DoTagSettings');
		// Settings → Automatic replies and the banner over the list (js/auto-reply*.js, auto-reply.php)
		$this->addTemplate('templates/SettingsMvAutoReply.html');
		$this->addJsonHook('NcmvAutoReply', 'DoAutoReply');
		$this->addHook('filter.action-params', 'AutoReplyActionParams');
		// "Select all in this folder" (js/select-all.js)
		$this->addJsonHook('NcmvFolderUids', 'DoFolderUids');
		// Quick filters with a text search (js/quick-filters.js, quick-filter.php)
		$this->addHook('filter.action-params', 'FilterActionParams');
		$this->addHook('imap.after-login', 'AfterImapLogin');
		// "Moved to Trash · Undo" (js/undo.js, undo-move.php)
		$this->addHook('json.before-MessageMove', 'BeforeMessageMove');
		$this->addHook('json.after-MessageMove', 'AfterMessageMove');
		$this->addJsonHook('NcmvUndoMove', 'DoUndoMove');
		// "Sending · Undo" (js/undo-send.js, undo-send.php)
		$this->addHook('json.before-SendMessage', 'BeforeSendMessage');
		$this->addJsonHook('NcmvSendState', 'DoSendState');
		$this->addJsonHook('NcmvSendUndo', 'DoSendUndo');
		// Saved replies in the compose window (js/saved-replies.js, saved-replies.php)
		$this->addJsonHook('NcmvReplies', 'DoReplies');
		$this->addJsonHook('NcmvReplySave', 'DoReplySave');
		$this->addJsonHook('NcmvReplyDelete', 'DoReplyDelete');
		// Scheduled messages also go out with SnappyMail closed (js/send-later.js, send-later.php)
		$this->addJsonHook('NcmvLaterState', 'DoLaterState');
		$this->addJsonHook('NcmvLaterPassword', 'DoLaterPassword');
		$this->addJsonHook('NcmvLaterForget', 'DoLaterForget');
		$this->addHook('nextcloud.cron', 'SendLaterCron');
	}

	/**
	 * Sends the user's own settings along with the page: tags (tag-manage.php), favourite folders,
	 * whether automatic replies are on (auto-reply.php)
	 */
	public function FilterAppDataPluginSection(bool $bAdmin, bool $bAuth, array &$aConfig) : void
	{
		if (!$bAdmin && $bAuth) {
			try {
				$aSettings = $this->getUserSettings();
				$aConfig['tags'] = $aSettings['tags'] ?? [];
				$aConfig['favorites'] = $aSettings['favorites'] ?? [];
				// only what the banner over the list needs, not the message
				$aReply = $aSettings['autoReply'] ?? [];
				$aConfig['autoReply'] = \array_intersect_key(\is_array($aReply) ? $aReply : [], \array_flip(['on', 'period', 'start', 'end']));
			} catch (\Throwable $oException) {
				\SnappyMail\Log::warning('NCMV', "user settings: {$oException->getMessage()}");
			}
		}
	}

	/**
	 * Every message UID in a folder, or in the current search of it, so "select all in this
	 * folder" can act on more than the loaded page. Uses core's own search parser, so the result
	 * matches what the message list shows.
	 */
	public function DoFolderUids() : array
	{
		$sFolder = (string) $this->jsonParam('folder', '');
		if (!\strlen($sFolder)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::CantGetMessageList);
		}
		$oImap = $this->imapClient();
		$oImap->FolderExamine($sFolder);
		$bUseCache = false;
		$oCriterias = \MailSo\Imap\SearchCriterias::fromString(
			$oImap,
			$sFolder,
			(string) $this->jsonParam('search', ''),
			!empty($this->jsonParam('hideDeleted', 1)),
			$bUseCache
		);
		$aUids = \array_map('intval', $oImap->MessageSearch((string) $oCriterias, true));
		return $this->jsonResponse(__FUNCTION__, $aUids);
	}

	/**
	 * The mail server connection of this request, logged in. Core's own (protected)
	 * initMailClientConnection() does the same for core's actions.
	 */
	private function imapClient() : \MailSo\Imap\ImapClient
	{
		$oActions = \RainLoop\Api::Actions();
		$oImap = $oActions->ImapClient();
		if (!$oImap->IsLoggined()) {
			$oActions->getAccountFromToken()->ImapConnectAndLogin($oActions->Plugins(), $oImap, $oActions->Config());
		}
		return $oImap;
	}

	protected function configMapping() : array
	{
		return [
			\RainLoop\Plugins\Property::NewInstance('one_bar')->SetLabel('One action bar')
				->SetType(\RainLoop\Enumerations\PluginPropertyType::BOOL)
				->SetDescription('One toolbar over the message list and the message, instead of one per panel')
				->SetAllowedInJs(true)
				->SetDefaultValue(true)
		];
	}
}
