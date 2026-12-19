<?php

/**
 * The favourite folders of the folder panel (js/favorites.js), saved for this user's mail account
 */
trait NcmvFavorites
{
	public function DoFavorites() : array
	{
		$aFolders = \json_decode((string) $this->jsonParam('folders', ''), true);
		if (!\is_array($aFolders)) {
			throw new \RainLoop\Exceptions\ClientException(\RainLoop\Notifications::InvalidInputArgument);
		}
		$aFolders = \array_filter($aFolders, fn($mName) => \is_string($mName) && \strlen($mName) && 1000 > \strlen($mName));
		return $this->jsonResponse(__FUNCTION__, $this->saveUserSettings([
			'favorites' => \array_slice(\array_values(\array_unique($aFolders)), 0, 200)
		]));
	}
}
