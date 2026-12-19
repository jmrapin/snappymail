<?php

/**
 * "Undo" after messages were moved, archived, marked as spam or deleted to Trash (js/undo.js).
 *
 * Moved messages get new UIDs, and core's MessageMove doesn't report them (it drops the server's
 * COPYUID answer). So the hooks around core's action note the target folder's UIDNEXT before the
 * move and list what arrived after it. Only when exactly as many messages arrived as were moved
 * are they surely the same ones; if new mail came in at that moment, no undo is offered.
 *
 * The hooks must never throw: Manager::RunHook() passes it on, which would fail the move itself.
 */
trait NcmvUndoMove
{
	private ?array $aUndoMove = null;

	public function BeforeMessageMove() : void
	{
		$this->aUndoMove = null;
		try {
			$sFrom = (string) $this->jsonParam('fromFolder', '');
			$sTo = (string) $this->jsonParam('toFolder', '');
			$aUids = static::uidList($this->jsonParam('uids', ''));
			if (!$aUids || !\strlen($sFrom) || !\strlen($sTo) || $sFrom === $sTo) {
				return;
			}
			$oImap = $this->imapClient();
			$iUidNext = (int) $oImap->FolderStatus($sTo)->UIDNEXT;
			if (!$iUidNext) {
				return;
			}
			$oImap->FolderSelect($sFrom);
			$sSet = 'UID ' . new \MailSo\Imap\SequenceSet($aUids);
			// core marks what goes to Trash and Spam as read: remember what was unread
			$bMarkAsRead = !empty($this->jsonParam('markAsRead', 0));
			$this->aUndoMove = [
				'from' => $sFrom,
				'to' => $sTo,
				'learning' => (string) $this->jsonParam('learning', ''),
				'uidNext' => $iUidNext,
				'uids' => static::sorted($oImap->MessageSearch($sSet)),
				'unseen' => $bMarkAsRead ? $oImap->MessageSearch($sSet . ' UNSEEN') : []
			];
		} catch (\Throwable $oException) {
			$this->aUndoMove = null;
			\SnappyMail\Log::warning('NCMV', "undo, before move: {$oException->getMessage()}");
		}
	}

	public function AfterMessageMove(array &$aResponse) : void
	{
		$aMove = $this->aUndoMove;
		$this->aUndoMove = null;
		if (!$aMove || empty($aResponse['Result'])) {
			return;
		}
		try {
			$oImap = $this->imapClient();
			$oInfo = $oImap->FolderSelect($aMove['to'], true);
			$iUidNext = $aMove['uidNext'];
			// "n:*" always includes the last message, even when its UID is below n
			$aNew = static::sorted(\array_filter(
				$oImap->MessageSearch("UID {$iUidNext}:*"),
				fn($iUid) => $iUid >= $iUidNext
			));
			if (!$aNew || \count($aNew) !== \count($aMove['uids'])) {
				return;
			}
			// the server numbers them in their old order, so old and new UIDs pair up
			$aPairs = \array_combine($aMove['uids'], $aNew);
			$aResponse['mvUndo'] = [
				'from' => $aMove['from'],
				'to' => $aMove['to'],
				'learning' => $aMove['learning'],
				'validity' => (int) $oInfo->UIDVALIDITY,
				'uids' => $aNew,
				'unseen' => \array_values(\array_intersect_key($aPairs, \array_flip($aMove['unseen'])))
			];
		} catch (\Throwable $oException) {
			\SnappyMail\Log::warning('NCMV', "undo, after move: {$oException->getMessage()}");
		}
	}

	/**
	 * Moves the messages back from "to" to "from", as they were: unread again, and without the
	 * junk mark the move gave them. Answers how many were still there to move.
	 */
	public function DoUndoMove() : array
	{
		$sFrom = (string) $this->jsonParam('from', '');
		$sTo = (string) $this->jsonParam('to', '');
		$aUids = static::uidList($this->jsonParam('uids', ''));
		if (!$aUids || !\strlen($sFrom) || !\strlen($sTo)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::CantMoveMessage);
		}
		$oImap = $this->imapClient();
		$oInfo = $oImap->FolderSelect($sTo);
		// the folder was recreated since: its UIDs now mean other messages
		if ((int) $oInfo->UIDVALIDITY !== (int) $this->jsonParam('validity', 0)) {
			return $this->jsonResponse(__FUNCTION__, ['moved' => 0]);
		}
		$aUids = static::sorted($oImap->MessageSearch('UID ' . new \MailSo\Imap\SequenceSet($aUids)));
		if ($aUids) {
			$this->restoreFlags($sTo, $aUids);
			$oImap->MessageMove($sTo, $sFrom, new \MailSo\Imap\SequenceSet($aUids));
		}
		return $this->jsonResponse(__FUNCTION__, ['moved' => \count($aUids)]);
	}

	private function restoreFlags(string $sFolder, array $aUids) : void
	{
		$oMail = $this->Manager()->Actions()->MailClient();
		$setFlag = fn(array $aList, string $sFlag, bool $bSet) =>
			$oMail->MessageSetFlag($sFolder, new \MailSo\Imap\SequenceSet($aList), $sFlag, $bSet, true);

		$aUnseen = \array_values(\array_intersect($aUids, static::uidList($this->jsonParam('unseen', ''))));
		$aUnseen && $setFlag($aUnseen, \MailSo\Imap\Enumerations\MessageFlag::SEEN, false);

		// the reverse of what core's DoMessageMove() did for "learning"
		$sLearning = $this->jsonParam('learning', '');
		if ('SPAM' === $sLearning) {
			$setFlag($aUids, \MailSo\Imap\Enumerations\MessageFlag::JUNK, false);
		} else if ('HAM' === $sLearning) {
			$setFlag($aUids, \MailSo\Imap\Enumerations\MessageFlag::NOTJUNK, false);
			$setFlag($aUids, \MailSo\Imap\Enumerations\MessageFlag::JUNK, true);
		}
	}

	private static function uidList($mUids) : array
	{
		return \array_values(\array_filter(
			\array_map('intval', \explode(',', (string) $mUids)),
			fn($iUid) => 0 < $iUid
		));
	}

	private static function sorted(array $aUids) : array
	{
		$aUids = \array_values(\array_unique(\array_map('intval', $aUids)));
		\sort($aUids);
		return $aUids;
	}
}
