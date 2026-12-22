<?php

/**
 * What's new (js/guide.js): the date of the last release the user has seen, kept with the mail
 * account's settings so every computer and browser knows it. Without "seen" it only answers; with
 * one it saves it, but never an older date than the one kept (two open windows, an old cached page).
 */
trait NcmvGuide
{
	public function DoGuideSeen() : array
	{
		$sKept = (string) ($this->getUserSettings()['guideSeen'] ?? '');
		$sSeen = (string) $this->jsonParam('seen', '');
		if (\strlen($sSeen)) {
			// "2026-12-22", or "2026-12-22.2" for a second release that day (sorts after the first)
			if (!\preg_match('/^\d{4}-\d{2}-\d{2}(\.\d+)?$/', $sSeen)) {
				throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
			}
			if ($sSeen > $sKept) {
				if (!$this->saveUserSettings(['guideSeen' => $sSeen])) {
					throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::UnknownError);
				}
				$sKept = $sSeen;
			}
		}
		// an object: core takes an empty Result (nothing seen yet) for a failed request
		return $this->jsonResponse(__FUNCTION__, ['seen' => $sKept]);
	}
}
