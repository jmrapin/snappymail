<?php

namespace OCA\SnappyMail\Notification;

use OCA\SnappyMail\AppInfo\Application;
use OCP\IURLGenerator;
use OCP\L10N\IFactory;
use OCP\Notification\INotification;
use OCP\Notification\INotifier;
use OCP\Notification\UnknownNotificationException;

/**
 * Texts of SnappyMail's Nextcloud notifications. They are about messages sent later by a background
 * job (see BackgroundJob\PluginsJob), when nobody is there to see an error.
 */
class Notifier implements INotifier
{
	public function __construct(
		private IFactory $l10nFactory,
		private IURLGenerator $urlGenerator
	)
	{
	}

	public function getID(): string
	{
		return Application::APP_ID;
	}

	public function getName(): string
	{
		return 'SnappyMail';
	}

	public function prepare(INotification $notification, string $languageCode): INotification
	{
		if (Application::APP_ID !== $notification->getApp()) {
			throw new UnknownNotificationException();
		}
		$l = $this->l10nFactory->get(Application::APP_ID, $languageCode);
		$sEmail = (string) ($notification->getSubjectParameters()['email'] ?? '');
		switch ($notification->getSubject()) {
			case 'send_later_failed':
				$notification
					->setParsedSubject($l->t('A scheduled email was not sent'))
					->setParsedMessage($l->t('The mail server did not accept it. It is still in the Scheduled folder of %s, with a flag.', [$sEmail]));
				break;
			case 'send_later_password':
				$notification
					->setParsedSubject($l->t('Scheduled emails are waiting'))
					->setParsedMessage($l->t('The saved password for %s no longer works. Open SnappyMail to send them now, then update the password in your SnappyMail settings in Nextcloud.', [$sEmail]));
				break;
			case 'send_later_app_password':
				$notification
					->setParsedSubject($l->t('Scheduled emails are waiting'))
					->setParsedMessage($l->t('The app password for %s no longer works. Open SnappyMail to send them now, and choose "Send later" in a new message to enter a new app password.', [$sEmail]));
				break;
			default:
				throw new UnknownNotificationException();
		}
		return $notification
			->setLink($this->urlGenerator->linkToRouteAbsolute('snappymail.page.index'))
			->setIcon($this->urlGenerator->getAbsoluteURL(
				$this->urlGenerator->imagePath(Application::APP_ID, 'favicon-mask.svg')
			));
	}
}
