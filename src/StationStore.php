<?php
declare(strict_types=1);

/** Последние показания и история мощности по пятиминуткам. */
final class StationStore
{
    private const STEP = 300;
    private const KEEP_DAYS = 30;

    public function __construct(private PDO $db)
    {
        $db->exec('CREATE TABLE IF NOT EXISTS latest (id INTEGER PRIMARY KEY CHECK (id = 1), at REAL NOT NULL, json TEXT NOT NULL)');
        $db->exec('CREATE TABLE IF NOT EXISTS power (slot INTEGER PRIMARY KEY, total REAL NOT NULL, samples INTEGER NOT NULL)');
    }

    public function save(Snapshot $snapshot, float $now): void
    {
        $this->db->beginTransaction();
        $this->db->prepare('INSERT INTO latest (id, at, json) VALUES (1, ?, ?)
            ON CONFLICT (id) DO UPDATE SET at = excluded.at, json = excluded.json')->execute([$now, $snapshot->toJson()]);
        $this->db->prepare('INSERT INTO power (slot, total, samples) VALUES (?, ?, 1)
            ON CONFLICT (slot) DO UPDATE SET total = total + excluded.total, samples = samples + 1')
            ->execute([intdiv((int) $now, self::STEP), $snapshot->watts()]);
        $this->db->prepare('DELETE FROM power WHERE slot < ?')
            ->execute([intdiv((int) $now - self::KEEP_DAYS * 86400, self::STEP)]);
        $this->db->commit();
    }

    /** Показания и их возраст. Возраст, а не время: часы телефона и сервера могут расходиться. */
    public function latest(float $now): ?array
    {
        $row = $this->db->query('SELECT at, json FROM latest')->fetch(PDO::FETCH_ASSOC);
        return $row ? ['ageMs' => max(0, (int) (($now - $row['at']) * 1000))] + json_decode($row['json'], true) : null;
    }

    /** Сутки по 5 минут; null там, где данных не было. */
    public function lastDay(float $now): array
    {
        $last = intdiv((int) $now, self::STEP);
        $first = $last - 288;
        $query = $this->db->prepare('SELECT slot, total / samples FROM power WHERE slot >= ?');
        $query->execute([$first]);
        $known = $query->fetchAll(PDO::FETCH_KEY_PAIR);
        return array_map(fn(int $slot) => [
            't' => $slot * self::STEP * 1000,
            'p' => isset($known[$slot]) ? round((float) $known[$slot], 1) : null,
        ], range($first, $last));
    }
}
