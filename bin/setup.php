<?php
declare(strict_types=1);
// Спрашивает пароль для сайта и создаёт ключ для Volt. Запуск: php bin/setup.php [адрес сайта]
// Пароль нигде не сохраняется, в файл попадает только его хеш.
$site = rtrim($argv[1] ?? 'https://voltstation.pp.ua', '/');
$private = getenv('VOLT_PRIVATE') ?: dirname(__DIR__) . '/private';
$voltDir = getenv('VOLT_APP_SUPPORT') ?: getenv('HOME') . '/Library/Application Support/VOLT';

function ask(string $question): string
{
    echo $question;
    if (stream_isatty(STDIN)) shell_exec('stty -echo');
    $answer = trim((string) fgets(STDIN));
    if (stream_isatty(STDIN)) shell_exec('stty echo');
    echo "\n";
    return $answer;
}

$password = ask('Придумайте пароль для сайта (не короче 10 символов, при вводе не виден): ');
if (mb_strlen($password) < 10) exit("Слишком короткий пароль. Ничего не изменено.\n");
if (ask('Повторите пароль: ') !== $password) exit("Пароли не совпали. Ничего не изменено.\n");

umask(0077);
foreach ([$private, $voltDir] as $dir) if (!is_dir($dir)) mkdir($dir, 0700, true);
$key = bin2hex(random_bytes(32));
file_put_contents("$private/config.php", '<?php return ' . var_export([
    'password_hash' => password_hash($password, PASSWORD_DEFAULT),
    'push_key_hash' => hash('sha256', $key),
    'cookie_secret' => bin2hex(random_bytes(32)),
], true) . ";\n");
file_put_contents("$voltDir/upload.json", json_encode(['url' => "$site/api.php?do=push", 'key' => $key], JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
echo "Готово. Volt будет отправлять данные на $site\n";
