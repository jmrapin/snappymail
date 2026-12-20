<?php

require_once __DIR__ . '/send-later-plugins.php';

use SnappyMail\SensitiveString;

/**
 * The password with which the server signs in to a mailbox to send its scheduled messages while the
 * user is away (send-later.php). Either
 *  - "saved": the one in the user's Nextcloud settings, with which SnappyMail signs in by itself. It
 *    is read there each time and not copied, so a change counts at once; or
 *  - "own": an app password entered in js/send-later-password.js, when the first doesn't exist or work.
 *
 * One file per mailbox in APP_PRIVATE_DATA/ncmv-later says who the user is. An app password is in it,
 * encrypted with the secret from Nextcloud's config.php, so the data folder alone doesn't reveal it.
 */
class NcmvSendLaterPassword
{
	// refused sign-ins in a row before it counts as no longer valid: one refusal can be a hiccup of
	// the mail server, but trying on and on gets this server banned there (fail2ban)
	private const REFUSALS = 3;

	public static function load(string $sEmail) : ?array
	{
		$sFile = static::file($sEmail);
		$aData = \is_file($sFile) ? \json_decode((string) \file_get_contents($sFile), true) : null;
		if (!\is_array($aData) || empty($aData['uid'])) {
			return null;
		}
		if (!static::isOwn($aData)) {
			// refusals of the old password say nothing about a new one
			$sVersion = static::savedVersion($aData['uid']);
			$aData = ($sVersion === $aData['version'] ? [] : ['refused' => 0, 'version' => $sVersion]) + $aData;
		}
		return $aData;
	}

	/**
	 * An app password, not the one from the Nextcloud settings
	 */
	public static function isOwn(?array $aData) : bool
	{
		return !empty($aData['secret']);
	}

	public static function usable(?array $aData) : bool
	{
		return $aData && static::REFUSALS > (int) ($aData['refused'] ?? 0);
	}

	/**
	 * With an app password, or without one to use the password in the user's Nextcloud settings
	 */
	public static function save(\RainLoop\Model\Account $oAccount, string $sUid, ?SensitiveString $oOwn = null) : void
	{
		static::store([
			'email' => $oAccount->Email(),
			'uid' => $sUid,
			'imapUser' => $oAccount->ImapUser(),
			'smtpUser' => $oAccount->SmtpUser(),
			'refused' => 0
		] + ($oOwn
			? ['secret' => static::crypto()->encrypt($oOwn->getValue())]
			: ['version' => static::savedVersion($sUid)]
		));
	}

	/**
	 * The password in the user's Nextcloud settings when it is for this mailbox. Same keys and
	 * encryption as the app's SnappyMailHelper::getLoginCredentials(), which needs a user session.
	 */
	public static function saved(string $sUid, string $sEmail) : ?SensitiveString
	{
		$oConfig = \OCP\Server::get(\OCP\IConfig::class);
		$sSavedEmail = (string) $oConfig->getUserValue($sUid, 'snappymail', 'snappymail-email');
		$sSecret = static::savedSecret($sUid);
		if (!$sSecret || \strtolower(\SnappyMail\IDN::emailToAscii($sSavedEmail))
			!== \strtolower(\SnappyMail\IDN::emailToAscii($sEmail))
		) {
			return null;
		}
		$mPassword = \SnappyMail\Crypt::DecryptUrlSafe($sSecret, \md5($sSavedEmail));
		return \is_string($mPassword) && \strlen($mPassword) ? new SensitiveString($mPassword) : null;
	}

	public static function remove(string $sEmail) : void
	{
		$sFile = static::file($sEmail);
		if (\is_file($sFile) && !\unlink($sFile)) {
			throw new \RuntimeException('app password not removed');
		}
	}

	/**
	 * Remembers how the sign-in went. True when the password has just stopped being valid.
	 */
	public static function result(array $aData, bool $bRefused) : bool
	{
		$iOld = (int) ($aData['refused'] ?? 0);
		$iNew = $bRefused ? $iOld + 1 : 0;
		if ($iNew !== $iOld) {
			static::store(['refused' => $iNew] + $aData);
		}
		return $bRefused && static::REFUSALS === $iNew;
	}

	/**
	 * The mailbox as an account that signs in with the password to use
	 */
	public static function account(array $aData) : \RainLoop\Model\Account
	{
		try {
			$oPassword = static::isOwn($aData)
				? new SensitiveString(static::crypto()->decrypt($aData['secret']))
				: static::saved($aData['uid'], $aData['email']);
		} catch (\Throwable $oException) {
			$oPassword = null;
		}
		if (!$oPassword) {
			// removed, or the secret in config.php changed: as good as a refused password
			throw new \MailSo\Imap\Exceptions\LoginBadCredentialsException;
		}
		return static::accountWith($aData['email'], $aData['imapUser'], $aData['smtpUser'], $oPassword);
	}

	/**
	 * Signs in to both servers, as sending will. Answers '' or what is wrong.
	 */
	public static function test(\RainLoop\Model\Account $oOpen, SensitiveString $oPassword) : string
	{
		$sService = 'IMAP';
		try {
			$oAccount = static::accountWith($oOpen->Email(), $oOpen->ImapUser(), $oOpen->SmtpUser(), $oPassword);
			static::imap($oAccount)->Disconnect();
			$sService = 'SMTP';
			static::smtp($oAccount)->Disconnect();
			return '';
		} catch (\Throwable $oException) {
			\SnappyMail\Log::warning('NCMV', "send later, {$sService} test: {$oException->getMessage()}");
			return static::isRefusal($oException) ? "{$sService}_REFUSED" : 'NO_CONNECTION';
		}
	}

	/**
	 * A wrong password, not a server that offers no usable way to sign in ("BadMethod")
	 */
	public static function isRefusal(\Throwable $oException) : bool
	{
		return $oException instanceof \MailSo\Imap\Exceptions\LoginBadCredentialsException
			|| $oException instanceof \MailSo\Smtp\Exceptions\LoginBadCredentialsException;
	}

	public static function imap(\RainLoop\Model\Account $oAccount) : \MailSo\Imap\ImapClient
	{
		$oActions = \RainLoop\Api::Actions();
		$oImap = new \MailSo\Imap\ImapClient;
		$oImap->SetLogger($oActions->Logger());
		$oAccount->ImapConnectAndLogin(new NcmvSendLaterPlugins($oActions), $oImap, $oActions->Config());
		return $oImap;
	}

	public static function smtp(\RainLoop\Model\Account $oAccount) : \MailSo\Smtp\SmtpClient
	{
		$oActions = \RainLoop\Api::Actions();
		$oSmtp = new \MailSo\Smtp\SmtpClient;
		$oSmtp->SetLogger($oActions->Logger());
		$oAccount->SmtpConnectAndLogin(new NcmvSendLaterPlugins($oActions), $oSmtp);
		return $oSmtp;
	}

	private static function accountWith(
		string $sEmail, string $sImapUser, string $sSmtpUser, SensitiveString $oPassword
	) : \RainLoop\Model\Account
	{
		$oDomain = \RainLoop\Api::Actions()->DomainProvider()->getByEmailAddress($sEmail);
		if (!$oDomain) {
			throw new \RuntimeException("no mail server set up for {$sEmail}");
		}
		$oAccount = new \RainLoop\Model\MainAccount;
		$oAccount->setCredentials($oDomain, $sEmail, $sImapUser, $oPassword, $sSmtpUser, $oPassword);
		return $oAccount;
	}

	private static function savedSecret(string $sUid) : string
	{
		$oConfig = \OCP\Server::get(\OCP\IConfig::class);
		return (string) ($oConfig->getUserValue($sUid, 'snappymail', 'passphrase')
			?: $oConfig->getUserValue($sUid, 'snappymail', 'snappymail-password'));
	}

	/**
	 * Differs each time a password is saved: its encryption uses a random nonce
	 */
	private static function savedVersion(string $sUid) : string
	{
		return \hash('sha256', static::savedSecret($sUid));
	}

	private static function crypto() : object
	{
		return \OCP\Server::get(\OCP\Security\ICrypto::class);
	}

	private static function store(array $aData) : void
	{
		// written under another name first: a reader must not get half a file
		$sFile = static::file($aData['email']);
		$sNew = $sFile . '.' . \bin2hex(\random_bytes(4));
		if (!\file_put_contents($sNew, \json_encode($aData)) || !\chmod($sNew, 0600) || !\rename($sNew, $sFile)) {
			throw new \RuntimeException('app password not stored');
		}
	}

	private static function file(string $sEmail) : string
	{
		$sDir = APP_PRIVATE_DATA . 'ncmv-later';
		if (!\is_dir($sDir) && !\mkdir($sDir, 0700) && !\is_dir($sDir)) {
			throw new \RuntimeException('no folder for app passwords');
		}
		return "{$sDir}/" . \hash('sha256', \strtolower($sEmail)) . '.json';
	}
}
