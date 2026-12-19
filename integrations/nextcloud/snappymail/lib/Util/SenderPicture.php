<?php

namespace OCA\SnappyMail\Util;

use OCP\AppFramework\Http\DataDisplayResponse;
use OCP\AppFramework\Http\RedirectResponse;
use OCP\AppFramework\Http\Response;
use OCP\IURLGenerator;

/**
 * The picture of a sender for use outside SnappyMail (dashboard widget): the one the Avatars
 * extension shows in the message list, or Nextcloud's coloured initial when there is none.
 */
class SenderPicture
{
	private const SIZE = 64;

	public static function url(IURLGenerator $urlGenerator, \MailSo\Mime\Email $sender): string
	{
		$dkimPass = 'pass' === $sender->jsonSerialize()['dkimStatus'];
		return $urlGenerator->linkToRouteAbsolute('snappymail.page.avatar', [
			// as avatars.js: domain icons only for verified senders
			'bimi' => $dkimPass ? '1-' : '0-',
			'encodedEmail' => \MailSo\Base\Utils::UrlSafeBase64Encode(\mb_strtolower($sender->GetEmail())),
			'name' => static::name($sender)
		]);
	}

	public static function name(\MailSo\Mime\Email $sender): string
	{
		return \trim($sender->GetDisplayName()) ?: $sender->GetEmail();
	}

	public static function response(IURLGenerator $urlGenerator, string $bimi, string $encodedEmail, string $name): Response
	{
		$picture = static::find($bimi, $encodedEmail);
		$response = $picture
			? new DataDisplayResponse($picture[1], 200, ['Content-Type' => $picture[0]])
			: new RedirectResponse($urlGenerator->linkToRoute('core.GuestAvatar.getAvatar', [
				// a slash would end the name in that route
				'guestName' => \trim(\str_replace('/', ' ', $name)) ?: '?',
				'size' => static::SIZE
			]));
		$response->cacheFor(3600);
		return $response;
	}

	/**
	 * Uses the extension's JSON action, because its Avatar service ends the request when it finds nothing
	 */
	private static function find(string $bimi, string $encodedEmail): ?array
	{
		try {
			SnappyMailHelper::loadApp();
			[$dkimPass, $selector] = \explode('-', $bimi, 2) + ['0', ''];
			$actions = \RainLoop\Api::Actions();
			$actions->SetActionParams([
				'bimi' => (int) $dkimPass,
				'bimiSelector' => $selector,
				'email' => \MailSo\Base\Utils::UrlSafeBase64Decode($encodedEmail)
			]);
			$response = $actions->Plugins()->RunAdditionalJson('DoPluginAvatar');
			$result = $response['Result'] ?? null;
			if (!empty($result['data']) && \str_starts_with($result['type'], 'image/')) {
				return [$result['type'], \base64_decode($result['data'])];
			}
		} catch (\Throwable $e) {
			\OCP\Server::get(\Psr\Log\LoggerInterface::class)->info('Sender picture: ' . $e->getMessage(), ['app' => 'snappymail']);
		}
		return null;
	}
}
