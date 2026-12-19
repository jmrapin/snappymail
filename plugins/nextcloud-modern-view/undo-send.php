<?php

/**
 * "Undo" after Send (js/undo-send.js).
 *
 * The browser hands the message over at once and the server waits before it sends, so the message
 * also goes out when the browser is closed, the laptop sleeps or the connection drops meanwhile.
 * The wait is inside the request itself (the hook before core's SendMessage); core then sends as
 * always.
 *
 * Before the wait the message is saved in Drafts. Core removes that draft once the message is sent,
 * so if sending fails, or the server restarts, with nobody looking, the message is still there.
 *
 * A small file per waiting message is the switch between "send" and "undo": one of them removes or
 * renames it first, and that one wins.
 */
trait NcmvUndoSend
{
	private static int $iSendHoldSeconds = 10;

	/**
	 * Throws only to stop a message the user took back. Any other problem means: send it now.
	 */
	public function BeforeSendMessage() : void
	{
		$bSend = true;
		try {
			$sFile = $this->sendHoldFile('mvSend');
			if (!$sFile) {
				return;
			}
			\ignore_user_abort(true);
			\set_time_limit(300);
			$aDraft = $this->saveSendDraft();
			if ($aDraft) {
				$bSend = $this->waitToSend($sFile, $aDraft);
			}
		} catch (\Throwable $oException) {
			\SnappyMail\Log::warning('NCMV', "undo send: {$oException->getMessage()}");
		}
		if (!$bSend) {
			throw new \RainLoop\Exceptions\ClientException(
				\RainLoop\Notifications::CantSendMessage, null, 'mv-cancelled'
			);
		}
	}

	/**
	 * Is the message waiting yet? Answers its draft and the seconds left, as soon as it is.
	 */
	public function DoSendState() : array
	{
		$sFile = $this->sendHoldFile('id');
		$aState = null;
		for ($i = 0; $sFile && $i < 50 && !$aState; ++$i) {
			$i && \usleep(100000);
			\clearstatcache(true, $sFile);
			$aState = \is_file($sFile) ? \json_decode((string) @\file_get_contents($sFile), true) : null;
		}
		return $this->jsonResponse(__FUNCTION__, \is_array($aState) ? [
			'held' => true,
			'folder' => $aState['folder'],
			'uid' => $aState['uid'],
			'seconds' => \max(0, $aState['until'] - \time())
		] : ['held' => false]);
	}

	public function DoSendUndo() : array
	{
		$sFile = $this->sendHoldFile('id');
		return $this->jsonResponse(__FUNCTION__, [
			'cancelled' => $sFile && \is_file($sFile) && @\rename($sFile, $sFile . '.undo')
		]);
	}

	/**
	 * True when the message must go, false when the user took it back
	 */
	private function waitToSend(string $sFile, array $aDraft) : bool
	{
		$iUntil = \time() + static::$iSendHoldSeconds;
		// written under another name first: DoSendState must not read half a file
		if (!\file_put_contents("{$sFile}.new", \json_encode($aDraft + ['until' => $iUntil]))
		 || !\rename("{$sFile}.new", $sFile)) {
			return true;
		}
		do {
			\usleep(200000);
			\clearstatcache(true, $sFile);
		} while (\time() < $iUntil && \is_file($sFile));
		// Nextcloud logs a failed unlink() or rename() even with @, so look first; the result of the
		// call itself still decides when both happen at the same moment
		if (\is_file("{$sFile}.undo")) {
			@\unlink("{$sFile}.undo");
			return false;
		}
		return @\unlink($sFile) || !@\unlink("{$sFile}.undo");
	}

	/**
	 * Saves the message with core's own SaveMessage and lets core's SendMessage remove that draft.
	 * Null when it can't be saved; then there is no wait either.
	 */
	private function saveSendDraft() : ?array
	{
		$oActions = \RainLoop\Api::Actions();
		$aParams = $oActions->GetActionParams();
		$sDrafts = (string) ($aParams['mvDrafts'] ?? '');
		// the server's GnuPG would have to sign or encrypt twice in one request
		if (!\strlen($sDrafts) || !empty($aParams['signFingerprint']) || !empty($aParams['encryptFingerprints'])) {
			return null;
		}
		$aDraft = null;
		try {
			$oActions->SetActionParams(['saveFolder' => $sDrafts] + $aParams, 'DoSaveMessage');
			$aDraft = $oActions->DoSaveMessage()['Result'] ?? null;
		} finally {
			if (\is_array($aDraft) && !empty($aDraft['uid'])) {
				$aParams['messageFolder'] = $aDraft['folder'];
				$aParams['messageUid'] = $aDraft['uid'];
			} else {
				$aDraft = null;
			}
			$oActions->SetActionParams($aParams, 'DoSendMessage');
		}
		return $aDraft;
	}

	/**
	 * The file of the waiting message with the browser's random id, or '' without a valid id. The
	 * account is part of the name, so nobody can stop another user's message.
	 */
	private function sendHoldFile(string $sParam) : string
	{
		$sId = (string) $this->jsonParam($sParam, '');
		if (!\preg_match('/^[0-9a-f]{32}$/D', $sId)) {
			return '';
		}
		$sDir = APP_PRIVATE_DATA . 'ncmv-send';
		if (!\is_dir($sDir) && !@\mkdir($sDir, 0700) && !\is_dir($sDir)) {
			return '';
		}
		// left behind when the server stopped during a wait
		foreach (\glob("{$sDir}/*") ?: [] as $sOld) {
			\time() - 86400 > (int) @\filemtime($sOld) && @\unlink($sOld);
		}
		$sEmail = \RainLoop\Api::Actions()->getAccountFromToken()->Email();
		return "{$sDir}/" . \hash('sha256', "{$sEmail}\n{$sId}");
	}
}
