<?php
declare(strict_types=1);

$root = dirname(__DIR__);
foreach (['Snapshot', 'StationStore', 'Access'] as $class) require "$root/src/$class.php";

const COOKIE = 'volt_pass';
const MAX_BODY = 8192;

function reply(int $status, array $body): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body);
    exit;
}

ini_set('display_errors', '0');
set_exception_handler(function (Throwable $e) {
    error_log('volt: ' . $e->getMessage());
    reply(500, ['error' => 'server']);
});

$private = getenv('VOLT_PRIVATE') ?: "$root/private";
$secure = ($_SERVER['HTTPS'] ?? 'off') !== 'off' || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
$local = in_array($_SERVER['REMOTE_ADDR'], ['127.0.0.1', '::1'], true);
if (!$secure && !$local) reply(403, ['error' => 'https only']);

$db = new PDO("sqlite:$private/volt.sqlite", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_TIMEOUT => 5]);
$access = new Access(require "$private/config.php", $db);
$store = new StationStore($db);

$now = microtime(true);
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
$body = $post ? (string) file_get_contents('php://input', length: MAX_BODY) : '';
$viewer = fn() => $access->isValid((string) ($_COOKIE[COOKIE] ?? ''), (int) $now) ?: reply(401, ['error' => 'login']);

switch (($post ? 'POST ' : 'GET ') . ($_GET['do'] ?? '')) {
    case 'POST push':
        if (!$access->canPush($_SERVER['HTTP_X_VOLT_KEY'] ?? '')) reply(403, ['error' => 'key']);
        try {
            $store->save(Snapshot::fromJson($body), $now);
        } catch (InvalidArgumentException $e) {
            reply(422, ['error' => $e->getMessage()]);
        }
        reply(200, ['ok' => true]);

    case 'POST login':
        $ip = $_SERVER['REMOTE_ADDR'];
        if ($access->isBlocked($ip, (int) $now)) reply(429, ['error' => 'wait']);
        $pass = $access->login((string) (json_decode($body, true)['password'] ?? ''), $ip, (int) $now);
        if ($pass === null) reply(401, ['error' => 'password']);
        setcookie(COOKIE, $pass, ['expires' => (int) $pass, 'path' => '/', 'secure' => $secure, 'httponly' => true, 'samesite' => 'Strict']);
        reply(200, ['ok' => true]);

    case 'GET state':
        $viewer();
        reply(200, ['station' => $store->latest($now)]);

    case 'GET history':
        $viewer();
        reply(200, ['points' => $store->lastDay($now)]);

    default:
        reply(404, ['error' => 'unknown']);
}
