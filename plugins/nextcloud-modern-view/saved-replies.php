<?php

/**
 * Saved replies (js/saved-replies.js): texts the user inserts while writing, saved for this user's
 * mail account as [{ name, html }]. Each change is sent on its own, so two open windows don't
 * overwrite each other's list. The HTML is only ever put into the user's own editor, which cleans
 * it like pasted text.
 */
trait NcmvSavedReplies
{
	private static int $iRepliesMax = 100;
	private static int $iReplyBytes = 100000; // js/saved-replies.js checks the same limit first

	public function DoReplies() : array
	{
		return $this->jsonResponse(__FUNCTION__, $this->savedReplies());
	}

	/**
	 * Adds a reply, or replaces the one with the same name. Answers the new list.
	 */
	public function DoReplySave() : array
	{
		$sName = static::replyName($this->jsonParam('name', ''));
		$sHtml = \trim((string) $this->jsonParam('html', ''));
		$aReplies = $this->repliesWithout($sName);
		if (!\strlen($sHtml) || static::$iReplyBytes < \strlen($sHtml) || static::$iRepliesMax <= \count($aReplies)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		$aReplies[] = ['name' => $sName, 'html' => $sHtml];
		return $this->storeReplies(__FUNCTION__, $aReplies);
	}

	public function DoReplyDelete() : array
	{
		return $this->storeReplies(
			__FUNCTION__,
			$this->repliesWithout(static::replyName($this->jsonParam('name', '')))
		);
	}

	private function savedReplies() : array
	{
		$aReplies = $this->getUserSettings()['replies'] ?? [];
		return \is_array($aReplies) ? \array_values($aReplies) : [];
	}

	private function repliesWithout(string $sName) : array
	{
		$sName = \mb_strtolower($sName);
		return \array_values(\array_filter(
			$this->savedReplies(),
			fn($aReply) => \mb_strtolower($aReply['name'] ?? '') !== $sName
		));
	}

	private function storeReplies(string $sFunction, array $aReplies) : array
	{
		if (!$this->saveUserSettings(['replies' => $aReplies])) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::UnknownError);
		}
		return $this->jsonResponse($sFunction, $aReplies);
	}

	private static function replyName($mName) : string
	{
		$sName = \trim((string) $mName);
		if (!\strlen($sName) || 100 < \mb_strlen($sName)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		return $sName;
	}
}
