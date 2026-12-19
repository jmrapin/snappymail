<?php

/**
 * Quick filters (js/quick-filters.js) on top of a plain text search, e.g. "invoice" + Unread.
 *
 * Core combines filters only with "key=value" searches: in "invoice&unseen" it ignores "invoice".
 * So the page sends "mvtext=<base64url of invoice>&unseen". Core ignores the key it doesn't know
 * and applies the filter; the text is added here with the search condition core adds to every
 * search of the connection (Settings->search_filter), made by core's own search parser.
 */
trait NcmvQuickFilter
{
	/**
	 * That condition also applies to the list of all messages from which core picks the newest of
	 * each conversation. A conversation whose match is an older message would be missing, so such a
	 * search lists single messages. (An opened conversation, threadUid, is not affected.)
	 */
	public function FilterActionParams(string $sMethodName, array &$aParams) : void
	{
		if (!\str_ends_with($sMethodName, 'MessageList')) {
			return;
		}
		// core sends the list request as GET with everything in RawKey, or as POST
		$bRaw = !empty($aParams['RawKey']);
		$aValues = $bRaw ? static::rawValues((string) $aParams['RawKey']) : $aParams;
		if (!empty($aValues['useThreads']) && empty($aValues['threadUid'])
			&& '' !== static::quickText($aValues['search'] ?? '')
		) {
			$aValues['useThreads'] = 0;
			if ($bRaw) {
				$aParams['RawKey'] = \MailSo\Base\Utils::UrlSafeBase64Encode(\json_encode($aValues));
			} else {
				$aParams = $aValues;
			}
		}
	}

	/**
	 * Runs at every login to the mail server, so it must never throw
	 */
	public function AfterImapLogin($oAccount, $oImap, bool $bSuccess, $oSettings) : void
	{
		try {
			$aValues = static::rawValues((string) $this->jsonParam('RawKey', ''));
			$sText = static::quickText($aValues['search'] ?? $this->jsonParam('search', ''));
			if ($bSuccess && '' !== $sText) {
				// includes a search_filter from the admin's configuration
				$oSettings->search_filter =
					(string) \MailSo\Imap\SearchCriterias::fromString($oImap, '', $sText, false);
			}
		} catch (\Throwable $oException) {
			\SnappyMail\Log::warning('NCMV', "quick filter: {$oException->getMessage()}");
		}
	}

	private static function rawValues(string $sRawKey) : array
	{
		$mValues = \json_decode((string) \base64_decode(\strtr($sRawKey, '-_', '+/')), true);
		return \is_array($mValues) ? $mValues : [];
	}

	private static function quickText($mSearch) : string
	{
		return \is_string($mSearch) && \preg_match('/(?:^|&)mvtext=([\w-]+)(?:&|$)/D', $mSearch, $aMatch)
			? \trim(\preg_replace('/[\x00-\x1F]+/', ' ', (string) \base64_decode(\strtr($aMatch[1], '-_', '+/'))))
			: '';
	}
}
