<?php

/**
 * The other plugins' hooks for a sign-in in the background (send-later-password.php).
 *
 * Plugins use "imap.after-login" to work on the mailbox of the user who is signed in to SnappyMail:
 * search-filters reads their settings and applies their filters. In a background job nobody is, so
 * that throws and nothing would be sent. Hooks before that stay: they can change how to connect.
 */
class NcmvSendLaterPlugins extends \RainLoop\Plugins\Manager
{
	private \RainLoop\Plugins\Manager $oPlugins;

	// not the parent's: it would load all plugins again
	public function __construct(\RainLoop\Actions $oActions)
	{
		$this->oPlugins = $oActions->Plugins();
	}

	public function RunHook(string $sHookName, array $aArg = [], bool $bLogHook = true) : self
	{
		if (!\str_ends_with(\strtolower($sHookName), '.after-login')) {
			$this->oPlugins->RunHook($sHookName, $aArg, $bLogHook);
		}
		return $this;
	}
}
