<?php

declare(strict_types=1);

namespace Hemog;

/** The engine could not draw a card: unusable input, a timeout, or a crash. */
final class RenderError extends \RuntimeException
{
}

/** One photo of a wall. */
final class Item
{
    /**
     * @param string $photo the encoded photo; empty when it could not be fetched
     * @param string $badge a few characters in a disc: a score, a rank
     */
    public function __construct(
        public readonly string $photo,
        public readonly string $title = '',
        public readonly string $badge = '',
    ) {
    }
}

/** What makes a site's cards its own. Colors are #rrggbb; the rest are the contents of files. */
final class Brand
{
    /**
     * @param string $font     a static TrueType font, ideally bold
     * @param string $logo     SVG, PNG, WebP or JPEG, drawn up to 520×64
     * @param string $backdrop an image behind everything, 1200×630
     */
    public function __construct(
        public readonly string $background = '#0b0b0b',
        public readonly string $text = '#f5f5f5',
        public readonly string $accent = '#d90429',
        public readonly string $font = '',
        public readonly string $logo = '',
        public readonly string $backdrop = '',
    ) {
    }
}

final class Card
{
    /** @param bool $complete false when a photo was missing or broken: worth drawing again later */
    public function __construct(public readonly string $jpeg, public readonly bool $complete)
    {
    }
}

final class Hemog
{
    /** Where `vendor/bin/hemog-install` puts the engine. */
    public const ENGINE = __DIR__ . '/../bin/hemog';
    private const FONT = __DIR__ . '/../../python/hemog/fonts/Geist-Bold.ttf';

    /**
     * A tilted wall of photos, the most important first, with the logo and the title bottom left.
     *
     * @param iterable<Item> $items
     * @param string         $shape "portrait", or "landscape" for 16:9 boxes
     */
    public static function wall(
        string $title,
        iterable $items,
        string $shape = 'portrait',
        Brand $brand = new Brand(),
        int $quality = 85,
        int $threads = 4,
        float $timeout = 10,
        string $engine = self::ENGINE,
    ): Card {
        if (!\in_array($shape, ['portrait', 'landscape'], true)) {
            throw new \ValueError("unknown shape: $shape");
        }
        if (!is_executable($engine)) {
            throw new RenderError("no engine at $engine: run vendor/bin/hemog-install");
        }
        // files instead of pipes: neither side can block the other
        [$input, $output, $errors] = [tmpfile(), tmpfile(), tmpfile()];
        if (!$input || !$output || !$errors) {
            throw new RenderError('no temporary files');
        }
        self::writeFrame($input, $title, $items, $shape, $brand, $quality);
        rewind($input);
        // a process per card: a photo that crashes the decoder takes down one card, not the server
        $process = proc_open([$engine], [$input, $output, $errors], $pipes, null, ['BLOOD_THREADS' => (string) $threads]);
        if (!$process) {
            throw new RenderError('the engine did not start');
        }
        $deadline = microtime(true) + $timeout;
        while (($status = proc_get_status($process))['running']) {
            if (microtime(true) > $deadline) {
                proc_terminate($process, 9);
                proc_close($process);
                throw new RenderError("timed out after $timeout seconds");
            }
            usleep(1000);
        }
        proc_close($process);
        if ($status['signaled'] || !\in_array($status['exitcode'], [0, 3], true)) {
            $reason = trim(self::read($errors));
            throw new RenderError($reason ?: 'the engine crashed');
        }

        return new Card(self::read($output), $status['exitcode'] === 0);
    }

    /** @param resource $stream */
    private static function read($stream): string
    {
        // the engine moved the shared position without PHP noticing: seeking to 0 alone would do nothing
        fseek($stream, 0, SEEK_END);
        rewind($stream);

        return (string) stream_get_contents($stream);
    }

    /**
     * The engine's input: length-prefixed parts, described in engine/card.blood.
     *
     * @param resource       $stream
     * @param iterable<Item> $items
     */
    private static function writeFrame($stream, string $title, iterable $items, string $shape, Brand $brand, int $quality): void
    {
        $labels = $photos = [];
        foreach ($items as $item) {
            $labels[] = ['title' => $item->title, 'badge' => $item->badge];
            $photos[] = $item->photo;
        }
        $card = json_encode([
            'title' => $title,
            'shape' => $shape,
            'quality' => $quality,
            'background' => $brand->background,
            'text' => $brand->text,
            'accent' => $brand->accent,
            'items' => $labels,
        ], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
        $font = (string) file_get_contents(self::FONT);
        foreach ([$card, $brand->font, $font, $brand->logo, $brand->backdrop, ...$photos] as $part) {
            fwrite($stream, pack('V', \strlen($part)));
            fwrite($stream, $part);
        }
    }
}
