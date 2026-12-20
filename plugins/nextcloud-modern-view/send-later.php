<?php

require_once __DIR__ . '/send-later-password.php';

/**
 * Sends scheduled messages while SnappyMail is closed (js/send-later.js).
 *
 * The "send-later" plugin keeps what must go when and does the sending, but only while somebody has
 * the mailbox open. Here Nextcloud's background jobs do it too: the app's PluginsJob runs the hook
 * "nextcloud.cron" and the server signs in with a password from send-later-password.php.
 *
 * No message can go out twice: SendLater::due() works under a lock, whoever calls it.
 */
trait NcmvSendLater
{
	private static string $sCronJob = 'OCA\\SnappyMail\\BackgroundJob\\PluginsJob';

	/**
	 * For the open mailbox. "possible": this server can send by itself; "ready": it has a password
	 * for that; "own": that is an app password; "refused": which password the mail server does not
	 * accept, "saved" (in the user's Nextcloud settings) or "own".
	 */
	public function DoLaterState() : array
	{
		return $this->jsonResponse(__FUNCTION__, $this->laterState());
	}

	/**
	 * Tests the app password at the mail server and keeps it. Answers the new state, or what is wrong.
	 */
	public function DoLaterPassword() : array
	{
		$oAccount = \RainLoop\Api::Actions()->getAccountFromToken();
		$oPassword = new \SnappyMail\SensitiveString(\trim((string) $this->jsonParam('password', '')));
		$sUid = (string) \OCA\SnappyMail\Util\SnappyMailHelper::getUID();
		if (!$oPassword->length() || 200 < $oPassword->length() || !\strlen($sUid) || !static::laterPossible()) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		$sProblem = \hash_equals($oAccount->ImapPass(), $oPassword->getValue())
			? 'MAIN_PASSWORD'
			: NcmvSendLaterPassword::test($oAccount, $oPassword);
		if ($sProblem) {
			return $this->jsonResponse(__FUNCTION__, ['problem' => $sProblem]);
		}
		NcmvSendLaterPassword::save($oAccount, $sUid, $oPassword);
		static::laterNotification('', $sUid, $oAccount->Email());
		return $this->jsonResponse(__FUNCTION__, $this->laterState());
	}

	public function DoLaterForget() : array
	{
		NcmvSendLaterPassword::remove(\RainLoop\Api::Actions()->getAccountFromToken()->Email());
		return $this->jsonResponse(__FUNCTION__, $this->laterState());
	}

	/**
	 * Hook "nextcloud.cron": nobody is signed in and other background jobs follow, so never throw
	 */
	public function SendLaterCron() : void
	{
		if (!\class_exists('SendLater', false)) {
			return;
		}
		foreach (\SendLater::mailboxes() as $sEmail) {
			try {
				\SendLater::pending($sEmail) && $this->sendLaterMailbox($sEmail);
			} catch (\Throwable $oException) {
				// error_log() goes nowhere in a background job
				\OCP\Server::get(\Psr\Log\LoggerInterface::class)->error(
					"Send later, {$sEmail}: {$oException->getMessage()}",
					['app' => 'snappymail', 'exception' => $oException]
				);
			}
		}
	}

	private function sendLaterMailbox(string $sEmail) : void
	{
		$aData = NcmvSendLaterPassword::load($sEmail);
		if (!NcmvSendLaterPassword::usable($aData)) {
			return;
		}
		$oUser = \OCP\Server::get(\OCP\IUserManager::class)->get($aData['uid']);
		if (!$oUser) {
			NcmvSendLaterPassword::remove($sEmail);
			return;
		}
		if (!$oUser->isEnabled()) {
			return;
		}
		$aFailed = static::laterFailed($sEmail);
		if (NcmvSendLaterPassword::result($aData, $this->sendLaterDue($sEmail, $aData))) {
			static::laterNotification(
				NcmvSendLaterPassword::isOwn($aData) ? 'send_later_app_password' : 'send_later_password',
				$aData['uid'],
				$sEmail
			);
		}
		if (\array_diff(static::laterFailed($sEmail), $aFailed)) {
			static::laterNotification('send_later_failed', $aData['uid'], $sEmail);
		}
	}

	/**
	 * True when the mail server refused the password
	 */
	private function sendLaterDue(string $sEmail, array $aData) : bool
	{
		$oRefusal = null;
		try {
			$oAccount = NcmvSendLaterPassword::account($aData);
			$oImap = NcmvSendLaterPassword::imap($oAccount);
		} catch (\Throwable $oException) {
			if (NcmvSendLaterPassword::isRefusal($oException)) {
				return true;
			}
			throw $oException;
		}
		try {
			\SendLater::due($oImap, $sEmail, function () use ($oAccount, &$oRefusal) {
				// once refused, don't try the same password again for the next message
				if ($oRefusal) {
					throw $oRefusal;
				}
				try {
					return NcmvSendLaterPassword::smtp($oAccount);
				} catch (\Throwable $oException) {
					if (NcmvSendLaterPassword::isRefusal($oException)) {
						$oRefusal = $oException;
					}
					throw $oException;
				}
			}, fn() => [$oImap, false]);
		} finally {
			$oImap->Disconnect();
		}
		return !!$oRefusal;
	}

	private function laterState() : array
	{
		$oAccount = \RainLoop\Api::Actions()->getAccountFromToken();
		$sEmail = $oAccount->Email();
		$iWaiting = 0;
		$bPossible = static::laterPossible();
		$aData = $bPossible ? NcmvSendLaterPassword::load($sEmail) : null;
		$bOwn = NcmvSendLaterPassword::isOwn($aData);
		$bReady = $bOwn && NcmvSendLaterPassword::usable($aData);
		$sRefused = $bOwn && !$bReady ? 'own' : '';
		$sSaved = '';
		if ($bPossible && !$bReady) {
			$sSaved = $this->useSavedPassword($oAccount);
			$bReady = 'ready' === $sSaved;
			$sRefused = 'refused' === $sSaved ? 'saved' : $sRefused;
		}
		// each time, not only with a new password: Nextcloud drops the job when an update of the app
		// goes wrong for a moment
		$bReady && static::laterJob();
		if ($bPossible) {
			$iWaiting = \count(\SendLater::scheduled($sEmail)['emails']) - \count(static::laterFailed($sEmail));
		}
		return [
			'possible' => $bPossible,
			'ready' => $bReady,
			'own' => $bOwn && $bReady && !$sSaved,
			'refused' => $bReady ? '' : $sRefused,
			'email' => $sEmail,
			'waiting' => $iWaiting
		];
	}

	/**
	 * Takes the password from the user's Nextcloud settings if the mail server accepts it: 'ready',
	 * 'refused', or '' without one. Tested each time, as it may be an old one. When the mail server
	 * can't be reached now it counts as good: the background job finds out.
	 */
	private function useSavedPassword(\RainLoop\Model\Account $oAccount) : string
	{
		$sUid = (string) \OCA\SnappyMail\Util\SnappyMailHelper::getUID();
		$oPassword = NcmvSendLaterPassword::saved($sUid, $oAccount->Email());
		if (!$oPassword) {
			return '';
		}
		if (\str_ends_with(NcmvSendLaterPassword::test($oAccount, $oPassword), '_REFUSED')) {
			return 'refused';
		}
		NcmvSendLaterPassword::save($oAccount, $sUid);
		static::laterNotification('', $sUid, $oAccount->Email());
		return 'ready';
	}

	private static function laterPossible() : bool
	{
		return \class_exists('SendLater', false) && \class_exists('OCP\\Server') && \class_exists(static::$sCronJob);
	}

	private static function laterJob() : void
	{
		$oJobs = \OCP\Server::get(\OCP\BackgroundJob\IJobList::class);
		$oJobs->has(static::$sCronJob, null) || $oJobs->add(static::$sCronJob);
	}

	private static function laterFailed(string $sEmail) : array
	{
		return \array_column(
			\array_filter(\SendLater::scheduled($sEmail)['emails'], fn($aRow) => $aRow['failed']),
			'message_id'
		);
	}

	/**
	 * A Nextcloud notification (texts: the app's Notifier) in place of older ones; '' only removes them
	 */
	private static function laterNotification(string $sSubject, string $sUid, string $sEmail) : void
	{
		$oManager = \OCP\Server::get(\OCP\Notification\IManager::class);
		$oNotification = $oManager->createNotification();
		$oNotification->setApp('snappymail')->setUser($sUid)->setObject('send-later', \md5($sEmail));
		$oManager->markProcessed($oNotification);
		if ($sSubject) {
			$oNotification->setSubject($sSubject, ['email' => $sEmail])->setDateTime(new \DateTime);
			$oManager->notify($oNotification);
		}
	}
}
