<?php
declare(strict_types=1);
// Проверка сервера целиком на временной базе. Запуск: php tests/api.php
$root = dirname(__DIR__);
$dir = sys_get_temp_dir() . '/volt-test-' . bin2hex(random_bytes(4));
mkdir($dir, 0700);
$password = bin2hex(random_bytes(8));
$env = ['VOLT_PRIVATE' => $dir, 'VOLT_APP_SUPPORT' => $dir, 'PATH' => getenv('PATH')];
$base = 'http://127.0.0.1:4196';

$setup = proc_open([PHP_BINARY, "$root/bin/setup.php", $base], [['pipe', 'r'], ['pipe', 'w']], $pipes, null, $env);
fwrite($pipes[0], "$password\n$password\n"); fclose($pipes[0]);
stream_get_contents($pipes[1]); proc_close($setup);
$key = json_decode(file_get_contents("$dir/upload.json"), true)['key'];
$server = proc_open([PHP_BINARY, '-S', '127.0.0.1:4196', '-t', "$root/public"], [1 => ['file', '/dev/null', 'w'], 2 => ['file', "$dir/log", 'w']], $p, null, $env);
for ($k = 0; $k < 50 && !@fsockopen('127.0.0.1', 4196); $k++) usleep(50000);

function call(string $do, ?string $body = null, array $headers = []): array
{
    global $base;
    $c = curl_init("$base/api.php?do=$do");
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true, CURLOPT_HTTPHEADER => $headers]);
    if ($body !== null) curl_setopt($c, CURLOPT_POSTFIELDS, $body);
    [$head, $text] = explode("\r\n\r\n", curl_exec($c), 2);
    preg_match('/volt_pass=([^;]+)/', $head, $m);
    return [curl_getinfo($c, CURLINFO_RESPONSE_CODE), json_decode($text, true), $m[1] ?? '', $head];
}
$bad = 0;
function check(string $name, bool $ok): void { global $bad; $bad += !$ok; echo $ok ? 'ok   ' : 'FAIL ', $name, "\n"; }

$good = ['v' => 13.2, 'i' => -25, 's' => 78, 'cap' => 144, 'left' => 112.3, 'c' => [3301, 3298, 3302, 3299], 'r' => [.4, .5, .4, .5],
    'temp' => [26.1, 25, 31], 'cycles' => 18, 'bal' => 0, 'ba' => 0, 'err' => 2, 'chg' => 1, 'dis' => 1, 'acWatts' => 300, 'run' => 5];
$auth = ["X-Volt-Key: $key"];
$push = fn(array $change) => call('push', json_encode($change + $good), $auth)[0];

check('без входа показаний нет', call('state')[0] === 401 && call('history')[0] === 401);
check('чужой ключ отклонён', call('push', json_encode($good), ['X-Volt-Key: 0'])[0] === 403 && call('push', json_encode($good))[0] === 403);
[$code, , $pass, $head] = call('login', json_encode(['password' => $password]));
$cookie = ["Cookie: volt_pass=$pass"];
check('вход по паролю', $code === 200 && $pass !== '');
check('cookie закрыт от скриптов и чужих сайтов', stripos($head, 'httponly') && stripos($head, 'samesite=strict'));
check('до первых данных пусто', call('state', null, $cookie)[1] === ['station' => null]);
check('показания приняты', $push([]) === 200);
$s = call('state', null, $cookie)[1]['station'];
check('показания вернулись', $s['s'] == 78 && $s['c'] == $good['c'] && $s['ageMs'] < 3000 && $s['fan'] === null && !isset($s['run']));
check('вентилятор от ESP32', $push(['fan' => ['on' => true]]) === 200 && call('state', null, $cookie)[1]['station']['fan'] === ['on' => true]);
foreach (['разметка в числе' => ['v' => '<b>1</b>'], 'процент 101' => ['s' => 101], 'разметка в группах' => ['c' => ['<img>']], 'разная длина групп' => ['r' => [1]], 'нет значения' => ['i' => null], 'ключи в списке' => ['temp' => ['a' => 1, 'b' => 2, 'c' => 3]]] as $name => $change)
    check("отклонено: $name", $push($change) === 422);
check('не JSON отклонён', call('push', 'x', $auth)[0] === 422);
$push(['i' => -75]);
$points = call('history', null, $cookie)[1]['points'];
$known = array_filter(array_column($points, 'p'), fn($x) => $x !== null);
check('история за сутки, средняя мощность', count($points) === 289 && round(array_sum($known) / count($known)) < -330);
[$until, $sig] = explode('.', $pass);
check('поддельный пропуск отклонён', call('state', null, ['Cookie: volt_pass=' . ($until + 1) . ".$sig"])[0] === 401 && call('state', null, ['Cookie: volt_pass=x'])[0] === 401);
$codes = array_map(fn() => call('login', '{"password":"wrong"}')[0], range(1, 11));
check('подбор пароля остановлен', $codes === [...array_fill(0, 10, 401), 429]);
check('файлы вне сайта недоступны', call('../private/config.php')[0] === 404 && !str_contains((string) @file_get_contents("$base/../private/config.php"), 'password_hash'));

proc_terminate($server);
array_map('unlink', glob("$dir/*")); rmdir($dir);
echo $bad ? "Ошибок: $bad\n" : "Всё прошло\n";
exit($bad ? 1 : 0);
