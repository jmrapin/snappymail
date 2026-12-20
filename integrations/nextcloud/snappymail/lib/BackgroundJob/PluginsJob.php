<?php

namespace OCA\SnappyMail\BackgroundJob;

use OCA\SnappyMail\Util\SnappyMailHelper;
use OCP\AppFramework\Utility\ITimeFactory;
use OCP\BackgroundJob\TimedJob;

/**
 * Lets SnappyMail plugins do work while no browser is open: runs their "nextcloud.cron" hook each
 * time Nextcloud runs its background jobs. There is no user session, so a plugin must bring its own
 * credentials for the mail server.
 *
 * Not listed in appinfo/info.xml: a plugin that needs it adds it with \OCP\BackgroundJob\IJobList.
 */
class PluginsJob extends TimedJob
{
	public function __construct(ITimeFactory $time)
	{
		parent::__construct($time);
		// less than the usual 5 minutes of cron: with exactly 5, a run that starts a second
		// early skips the job and it only runs every 10 minutes
		$this->setInterval(60);
		$this->setTimeSensitivity(self::TIME_SENSITIVE);
	}

	protected function run($argument): void
	{
		// SnappyMail changes the umask; the jobs after this one need Nextcloud's
		$iUmask = \umask();
		try {
			SnappyMailHelper::loadApp();
			\RainLoop\Api::Actions()->Plugins()->RunHook('nextcloud.cron');
		} finally {
			\umask($iUmask);
		}
	}
}
