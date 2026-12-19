<?php

/**
 * Settings → Tags (js/tag-settings.js): list, rename and delete tags in the user's whole mailbox,
 * and keep their own colours, names and hidden tags.
 *
 * A tag is an IMAP keyword on the messages themselves; the mail server has no list of tags and
 * can't rename one. So every folder is visited. Each change is safe to run again: what is done
 * already is simply not found any more.
 */
trait NcmvTagManage
{
	private static int $iTagListSeconds = 60;

	/**
	 * Sends the user's own tag settings along with the page
	 */
	public function FilterAppDataPluginSection(bool $bAdmin, bool $bAuth, array &$aConfig) : void
	{
		if (!$bAdmin && $bAuth) {
			try {
				$aConfig['tags'] = $this->getUserSettings()['tags'] ?? [];
			} catch (\Throwable $oException) {
				\SnappyMail\Log::warning('NCMV', "tag settings: {$oException->getMessage()}");
			}
		}
	}

	/**
	 * Every keyword in use, with how many messages in how many folders have it
	 */
	public function DoTags() : array
	{
		$aTags = [];
		$bPartial = false;
		$iEnd = \time() + static::$iTagListSeconds;
		foreach ($this->tagFolders() as $sFolder) {
			if (\time() > $iEnd) {
				$bPartial = true;
				break;
			}
			try {
				foreach ($this->folderKeywords($sFolder) as $sTag) {
					$sKey = \mb_strtolower($sTag);
					$aTags[$sKey] ??= ['name' => $sTag, 'count' => 0, 'folders' => 0];
					$iCount = \count($this->taggedUids($sTag));
					$aTags[$sKey]['count'] += $iCount;
					$aTags[$sKey]['folders'] += $iCount ? 1 : 0;
				}
			} catch (\Throwable $oException) {
				$bPartial = true;
				\SnappyMail\Log::warning('NCMV', "tags in {$sFolder}: {$oException->getMessage()}");
			}
		}
		return $this->jsonResponse(__FUNCTION__, ['tags' => \array_values($aTags), 'partial' => $bPartial]);
	}

	/**
	 * Replaces "tag" with "to" on every message, or takes it off when "to" is empty.
	 * The new tag is set before the old one goes, so an error can't lose a tag.
	 */
	public function DoTagChange() : array
	{
		$sTag = static::validTag($this->jsonParam('tag', ''));
		if ('$' === $sTag[0]) {
			// the built-in tags ($label1, …) and the mail system's own keywords stay as they are
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		$sTo = (string) $this->jsonParam('to', '');
		$sTo = \strlen($sTo) ? static::validTag($sTo) : '';
		if (\mb_strtolower($sTag) === \mb_strtolower($sTo)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		// a big mailbox takes a while; closing the page must not stop it half way
		\ignore_user_abort(true);
		\set_time_limit(0);

		$aResult = ['messages' => 0, 'folders' => 0, 'failed' => 0];
		foreach ($this->tagFolders() as $sFolder) {
			try {
				if (!\in_array(\mb_strtolower($sTag), \array_map('mb_strtolower', $this->folderKeywords($sFolder)))) {
					continue;
				}
				$aUids = $this->taggedUids($sTag);
				if ($aUids) {
					$this->replaceTag($aUids, $sTag, $sTo);
					$aResult['messages'] += \count($aUids);
					++$aResult['folders'];
				}
			} catch (\Throwable $oException) {
				++$aResult['failed'];
				\SnappyMail\Log::warning('NCMV', "tag change in {$sFolder}: {$oException->getMessage()}");
			}
		}
		return $this->jsonResponse(__FUNCTION__, $aResult);
	}

	/**
	 * Saves { colors: {tag: colour}, names: {tag: name}, hidden: [tag] }, for this user only
	 */
	public function DoTagSettings() : array
	{
		$aIn = \json_decode((string) $this->jsonParam('settings', ''), true);
		if (!\is_array($aIn)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		$strings = fn($mList) => \array_slice(\array_filter(
			\is_array($mList) ? $mList : [],
			fn($mValue) => \is_string($mValue) && \strlen($mValue) && 100 >= \mb_strlen($mValue)
		), 0, 500, true);
		return $this->jsonResponse(__FUNCTION__, $this->saveUserSettings(['tags' => [
			'colors' => \array_filter($strings($aIn['colors'] ?? []), fn($sColor) => \ctype_lower($sColor)),
			'names' => $strings($aIn['names'] ?? []),
			'hidden' => \array_values($strings($aIn['hidden'] ?? []))
		]]));
	}

	/**
	 * Full names of the folders that have messages
	 */
	private function tagFolders() : array
	{
		$aFolders = [];
		foreach ($this->imapClient()->FolderStatusList('', '*') as $oFolder) {
			if ($oFolder->Selectable() && 0 !== $oFolder->MESSAGES) {
				$aFolders[] = $oFolder->FullName;
			}
		}
		return $aFolders;
	}

	/**
	 * Opens the folder and answers the keywords it knows, without the mail system's own.
	 * SELECT, because Dovecot gives no PERMANENTFLAGS on EXAMINE.
	 */
	private function folderKeywords(string $sFolder) : array
	{
		return \array_values(\array_filter(
			$this->imapClient()->FolderSelect($sFolder)->PermanentFlags,
			fn($sFlag) => \strlen($sFlag) && '\\' !== $sFlag[0]
				&& ('$' !== $sFlag[0] || \preg_match('/^\\$(label[1-5]|important)$/Di', $sFlag))
		));
	}

	private function taggedUids(string $sTag) : array
	{
		return $this->imapClient()->MessageSearch('KEYWORD ' . \MailSo\Imap\Flag::fromUTF8($sTag));
	}

	private function replaceTag(array $aUids, string $sTag, string $sTo) : void
	{
		$oImap = $this->imapClient();
		$oRange = new \MailSo\Imap\SequenceSet($aUids);
		\strlen($sTo)
			&& $oImap->MessageStoreFlag($oRange, [$sTo], \MailSo\Imap\Enumerations\StoreAction::ADD_FLAGS_SILENT);
		$oImap->MessageStoreFlag($oRange, [$sTag], \MailSo\Imap\Enumerations\StoreAction::REMOVE_FLAGS_SILENT);
	}

	/**
	 * Refuses \Seen and the like, and characters a keyword can't have
	 */
	private static function validTag($mTag) : string
	{
		$sTag = \trim((string) $mTag);
		if (!\strlen($sTag) || '\\' === $sTag[0] || 50 < \mb_strlen($sTag) || !\MailSo\Imap\Flag::validate($sTag)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		return $sTag;
	}
}
