<?php
declare(strict_types=1);

/** Показания станции. Пропускает только числа в разумных пределах, остальное отклоняет. */
final class Snapshot
{
    private function __construct(private array $values) {}

    /** @throws InvalidArgumentException */
    public static function fromJson(string $json): self
    {
        $in = json_decode($json, true);
        if (!is_array($in)) throw new InvalidArgumentException('not a JSON object');

        $cells = self::numbers($in, 'c', 1, 32, 500, 5500);
        return new self([
            'v' => self::number($in, 'v', 0, 200),
            'i' => self::number($in, 'i', -2000, 2000),
            's' => (int) self::number($in, 's', 0, 100),
            'cap' => self::number($in, 'cap', 0.001, 10000),
            'left' => self::number($in, 'left', 0, 11000),
            'c' => $cells,
            'r' => self::numbers($in, 'r', count($cells), count($cells), 0, 65535),
            'temp' => self::numbers($in, 'temp', 3, 3, -4000, 4000),
            'cycles' => (int) self::number($in, 'cycles', 0, 4294967295),
            'bal' => (int) self::number($in, 'bal', 0, 255),
            'ba' => self::number($in, 'ba', -100, 100),
            'err' => (int) self::number($in, 'err', 0, 4294967295),
            'chg' => (int) self::number($in, 'chg', 0, 255),
            'dis' => (int) self::number($in, 'dis', 0, 255),
            'acWatts' => isset($in['acWatts']) ? self::number($in, 'acWatts', 0, 100000) : null,
            // Появится вместе с ESP32.
            'fan' => is_bool($in['fan']['on'] ?? null) ? ['on' => $in['fan']['on']] : null,
        ]);
    }

    public function watts(): float { return $this->values['v'] * $this->values['i']; }

    public function toJson(): string { return json_encode($this->values, JSON_THROW_ON_ERROR); }

    private static function number(array $in, string $key, float $min, float $max): float
    {
        return self::check($in[$key] ?? null, $key, $min, $max);
    }

    private static function numbers(array $in, string $key, int $least, int $most, float $min, float $max): array
    {
        $list = $in[$key] ?? null;
        if (!is_array($list) || !array_is_list($list) || count($list) < $least || count($list) > $most)
            throw new InvalidArgumentException("bad list: $key");
        return array_map(fn($x) => self::check($x, $key, $min, $max), $list);
    }

    private static function check(mixed $x, string $key, float $min, float $max): float
    {
        if ((!is_int($x) && !is_float($x)) || $x < $min || $x > $max)
            throw new InvalidArgumentException("bad number: $key");
        return (float) $x;
    }
}
