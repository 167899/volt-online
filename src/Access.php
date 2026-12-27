<?php
declare(strict_types=1);

/** Кто может смотреть (пароль → подписанный cookie) и кто может присылать данные (ключ). */
final class Access
{
    private const REMEMBER = 90 * 86400;
    private const TRIES = 10;
    private const TRIES_WINDOW = 900;

    public function __construct(private array $config, private PDO $db)
    {
        $db->exec('CREATE TABLE IF NOT EXISTS failed_logins (ip TEXT NOT NULL, at INTEGER NOT NULL)');
    }

    public function canPush(string $key): bool
    {
        return hash_equals($this->config['push_key_hash'], hash('sha256', $key));
    }

    public function isBlocked(string $ip, int $now): bool
    {
        $this->db->prepare('DELETE FROM failed_logins WHERE at < ?')->execute([$now - self::TRIES_WINDOW]);
        $query = $this->db->prepare('SELECT COUNT(*) FROM failed_logins WHERE ip = ?');
        $query->execute([$ip]);
        return $query->fetchColumn() >= self::TRIES;
    }

    /** Пропуск на 90 дней или null, если пароль неверный. */
    public function login(string $password, string $ip, int $now): ?string
    {
        if (!password_verify($password, $this->config['password_hash'])) {
            $this->db->prepare('INSERT INTO failed_logins (ip, at) VALUES (?, ?)')->execute([$ip, $now]);
            return null;
        }
        $until = $now + self::REMEMBER;
        return $until . '.' . $this->sign($until);
    }

    public function isValid(string $pass, int $now): bool
    {
        [$until, $signature] = explode('.', $pass, 2) + ['', ''];
        return ctype_digit($until) && (int) $until > $now && hash_equals($this->sign((int) $until), $signature);
    }

    // Хеш пароля входит в подпись: после смены пароля старые пропуска не действуют.
    private function sign(int $until): string
    {
        return hash_hmac('sha256', (string) $until, $this->config['cookie_secret'] . $this->config['password_hash']);
    }
}
