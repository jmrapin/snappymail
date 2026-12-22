<?php

/**
 * Settings → Automatic replies (js/auto-reply.js): an out-of-office answer that the mail server
 * sends, also while the Email app is closed.
 *
 * The choices are the user's own setting ("autoReply"); the mail server gets them as a Sieve
 * "vacation" block at the top of core's filter script (rainloop.user). Core rebuilds that script
 * from its list of rules whenever Settings → Filters saves it and would drop the block, so that
 * save is caught (filter.action-params, FiltersScriptSave) and the block put back. The block is not
 * one of core's rules, so the Filters list doesn't show it: this page is the one place to change it.
 */
trait NcmvAutoReply
{
	private static string $sReplyScript = 'rainloop.user';
	private static string $sReplyBegin = '# BEGIN:NCMV-AUTO-REPLY';
	private static string $sReplyEnd = '# END:NCMV-AUTO-REPLY';
	// one answer per sender per week: someone who writes five times gets one reply
	private static int $iReplyDays = 7;
	private static int $iReplyMaxText = 4000;

	/**
	 * Without "save" or "off" it only answers. With "save" it keeps the new choices and writes them to
	 * the mail server, "off" (the banner over the mail list) turns replies off and keeps the rest;
	 * with "activate" it also makes core's script the one that runs.
	 */
	public function DoAutoReply() : array
	{
		$aSettings = $this->autoReplySettings();
		$aState = $this->sieveState();
		$bSave = !empty($this->jsonParam('save', 0));
		if ($bSave || !empty($this->jsonParam('off', 0))) {
			$aSettings = $bSave
				? static::validReply($this->jsonParam('reply', []), $aState)
				: \array_merge($aSettings, ['on' => false]);
			if (!$this->saveUserSettings(['autoReply' => $aSettings])) {
				throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::UnknownError);
			}
			$sBody = $this->withAutoReply($aState['body'], $aSettings);
			$this->sieveProvider()->Save($aState['account'], static::$sReplyScript, $sBody);
			// a server without any active script: core's becomes the one, as Settings → Filters would do
			if ($this->jsonParam('activate', 0) || ('' === $aState['active'] && $aSettings['on'])) {
				$this->sieveProvider()->ActivateScript($aState['account'], static::$sReplyScript);
				$aState['active'] = static::$sReplyScript;
			}
		}
		return $this->jsonResponse(__FUNCTION__, [
			'reply' => $aSettings,
			'canReply' => \in_array('vacation', $aState['capa'], true),
			'canPeriod' => !\array_diff(['date', 'relational'], $aState['capa']),
			// the script that runs on the server, when it isn't core's: the block would do nothing
			'other' => static::$sReplyScript === $aState['active'] ? '' : $aState['active'],
			'domain' => $aState['domain']
		]);
	}

	/**
	 * filter.action-params: core saves its script, so the block goes back in. Runs inside core's
	 * request, so it must never throw; without the block the save still goes through.
	 */
	public function AutoReplyActionParams(string $sMethodName, array &$aParams) : void
	{
		if ('DoFiltersScriptSave' !== $sMethodName || static::$sReplyScript !== ($aParams['name'] ?? '')) {
			return;
		}
		try {
			$aParams['body'] = $this->withAutoReply((string) ($aParams['body'] ?? ''), $this->autoReplySettings());
		} catch (\Throwable $oException) {
			\SnappyMail\Log::warning('NCMV', "auto reply on filter save: {$oException->getMessage()}");
		}
	}

	private function autoReplySettings() : array
	{
		$aKept = $this->getUserSettings()['autoReply'] ?? [];
		return \array_merge(
			['on' => false, 'period' => false, 'start' => '', 'end' => '', 'text' => '', 'outside' => true, 'addresses' => []],
			\is_array($aKept) ? $aKept : []
		);
	}

	private function sieveProvider() : \RainLoop\Providers\Filters
	{
		$oActions = \RainLoop\Api::Actions();
		return new \RainLoop\Providers\Filters(
			new \RainLoop\Providers\Filters\SieveStorage($oActions->Plugins(), $oActions->Config())
		);
	}

	/**
	 * What the mail server can do, which script runs, core's script as it is now
	 */
	private function sieveState() : array
	{
		$oActions = \RainLoop\Api::Actions();
		$oAccount = $oActions->getAccountFromToken();
		if (!$oActions->GetCapa(\RainLoop\Enumerations\Capa::SIEVE, $oAccount)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::CantGetFilters);
		}
		$aLoaded = $this->sieveProvider()->Load($oAccount);
		$sActive = '';
		foreach ($aLoaded['Scripts'] ?? [] as $aScript) {
			empty($aScript['active']) || $sActive = (string) $aScript['name'];
		}
		$sEmail = $oAccount->Email();
		return [
			'account' => $oAccount,
			'capa' => \array_map('strtolower', $aLoaded['Capa'] ?? []),
			'active' => $sActive,
			'body' => (string) ($aLoaded['Scripts'][static::$sReplyScript]['body'] ?? ''),
			'domain' => \strtolower((string) \substr($sEmail, \strrpos($sEmail, '@') + 1)),
			'addresses' => $this->replyAddresses($oAccount)
		];
	}

	/**
	 * The user's addresses: the server answers only mail sent to one of them, not mailing lists
	 */
	private function replyAddresses(\RainLoop\Model\Account $oAccount) : array
	{
		$aAddresses = [\strtolower($oAccount->Email())];
		try {
			foreach (\RainLoop\Api::Actions()->GetIdentities($oAccount) as $oIdentity) {
				$aAddresses[] = \strtolower($oIdentity->Email());
			}
		} catch (\Throwable $oException) {
			\SnappyMail\Log::warning('NCMV', "auto reply identities: {$oException->getMessage()}");
		}
		return \array_values(\array_unique(\array_filter($aAddresses,
			fn($sAddress) => \preg_match('/^[^\s@"\\\\]+@[^\s@"\\\\]+$/', $sAddress))));
	}

	private static function validReply(mixed $mReply, array $aState) : array
	{
		$aReply = \is_array($mReply) ? $mReply : [];
		$bad = fn() => throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		$sText = \trim(\str_replace(["\r\n", "\r"], "\n", (string) ($aReply['text'] ?? '')));
		$bOn = !empty($aReply['on']);
		$bPeriod = !empty($aReply['period']);
		// times in UTC, to the minute: the browser turns them into the user's own time zone
		$sTime = '/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/';
		$sStart = (string) ($aReply['start'] ?? '');
		$sEnd = (string) ($aReply['end'] ?? '');
		if (static::$iReplyMaxText < \mb_strlen($sText) || ($bOn && !\strlen($sText))) {
			$bad();
		}
		if ($bPeriod && (!\preg_match($sTime, $sStart) || !\preg_match($sTime, $sEnd) || $sEnd <= $sStart)) {
			$bad();
		}
		return [
			'on' => $bOn,
			'period' => $bPeriod,
			'start' => $bPeriod ? $sStart : '',
			'end' => $bPeriod ? $sEnd : '',
			'text' => $sText,
			'outside' => !empty($aReply['outside']),
			'domain' => $aState['domain'],
			'addresses' => $aState['addresses']
		];
	}

	/**
	 * The script with the block taken out and, when replies are on, written again after the
	 * "require" lines at its top (Sieve wants every "require" before the first command)
	 */
	private function withAutoReply(string $sBody, array $aReply) : string
	{
		$sBody = \preg_replace('/' . \preg_quote(static::$sReplyBegin, '/') . '.*?'
			. \preg_quote(static::$sReplyEnd, '/') . '\R?/s', '', $sBody);
		if (empty($aReply['on']) || !\strlen($aReply['text'] ?? '')) {
			return $sBody;
		}
		\preg_match('/^(?:\s*require\s[^;]*;)*\R?/', $sBody, $aHead);
		$sHead = $aHead[0] ?? '';
		return $sHead . static::replyBlock($aReply) . \substr($sBody, \strlen($sHead));
	}

	private static function replyBlock(array $aReply) : string
	{
		$quote = fn($sValue) => '"' . \str_replace(['\\', '"'], ['\\\\', '\\"'], $sValue) . '"';
		$aRequire = ['vacation'];
		$aTests = [];
		if (!empty($aReply['period'])) {
			$aRequire = ['vacation', 'date', 'relational'];
			// a fixed zone, so both times compare as text; the server's text only adds the zone after them
			$aTests[] = 'currentdate :zone "+0000" :value "ge" "iso8601" ' . $quote($aReply['start'] . ':00');
			$aTests[] = 'currentdate :zone "+0000" :value "lt" "iso8601" ' . $quote($aReply['end'] . ':00');
		}
		if (empty($aReply['outside']) && !empty($aReply['domain'])) {
			$aTests[] = 'address :domain :is "from" ' . $quote($aReply['domain']);
		}
		$aAddresses = \array_map($quote, $aReply['addresses'] ?? []);
		$sVacation = 'vacation :days ' . static::$iReplyDays
			. ($aAddresses ? ' :addresses [' . \implode(', ', $aAddresses) . ']' : '')
			. ' ' . $quote(\str_replace("\n", "\r\n", $aReply['text'])) . ';';
		$aLines = [
			static::$sReplyBegin,
			'# Settings → Automatic replies in the Email app. Changes made here are overwritten.',
			'require ' . \json_encode($aRequire) . ';'
		];
		if ($aTests) {
			$aLines[] = (1 < \count($aTests) ? 'if allof(' . \implode(', ', $aTests) . ')' : 'if ' . $aTests[0]) . ' {';
			$aLines[] = "\t" . $sVacation;
			$aLines[] = '}';
		} else {
			$aLines[] = $sVacation;
		}
		$aLines[] = static::$sReplyEnd;
		return \implode("\r\n", $aLines) . "\r\n";
	}
}
