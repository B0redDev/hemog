<?php

declare(strict_types=1);

namespace Hemog;

/** The engine could not draw a card: unusable input, a timeout, or a crash. */
final class RenderError extends \RuntimeException
{
}

/** A path in the place of a file's contents would only be drawn as a missing image. */
function notAPath(string $bytes, string $what): void
{
    if ($bytes !== '' && \strlen($bytes) < 4096 && preg_match('#^[\w./\\\\: -]+\.(jpe?g|png|webp|gif|avif|svg|ttf|woff2?)$#i', $bytes)) {
        throw new \ValueError("$what should be the contents of a file, not its path: file_get_contents('$bytes')");
    }
}

/** One photo of a wall. */
final class Item
{
    /**
     * @param string $photo the encoded photo; empty when it could not be fetched
     * @param string $badge a few characters in a disc: a score, a rank
     * @param array<string, mixed> $data what else a template shows inside {{#items}}; images as Image
     */
    public function __construct(
        public readonly string $photo,
        public readonly string $title = '',
        public readonly string $badge = '',
        public readonly array $data = [],
    ) {
        notAPath($photo, 'the photo of an item');
    }
}

/** The contents of an image file, as a value in a template's data. */
final class Image
{
    public function __construct(public readonly string $bytes)
    {
    }
}

/** What makes a site's cards its own. Colors are #rrggbb; the rest are the contents of files. */
final class Brand
{
    /**
     * @param string $font        a .ttf, .woff or .woff2: bold, or variable, drawn at each weight
     * @param string $logo        SVG, PNG, WebP or JPEG, drawn up to 520×64
     * @param string $backdrop    an image behind everything, 1200×630
     * @param string $fontRegular the font for a template's regular text; when only $font is given it is used for both
     */
    public function __construct(
        public readonly string $background = '#0b0b0b',
        public readonly string $text = '#f5f5f5',
        public readonly string $accent = '#d90429',
        public readonly string $font = '',
        public readonly string $logo = '',
        public readonly string $backdrop = '',
        public readonly string $fontRegular = '',
    ) {
        foreach (['font' => $font, 'logo' => $logo, 'backdrop' => $backdrop, 'fontRegular' => $fontRegular] as $name => $bytes) {
            notAPath($bytes, "the $name of a brand");
        }
    }
}

final class Card
{
    /**
     * @param bool     $complete false when a photo was missing or broken: worth drawing again later
     * @param string[] $warnings what it could not show, in words: a name without a value, characters that no font has
     */
    public function __construct(
        public readonly string $jpeg,
        public readonly bool $complete,
        public readonly array $warnings = [],
    ) {
    }
}

/** A design made in the editor. */
final class Design
{
    public function __construct(public readonly string $template, public readonly Brand $brand)
    {
    }
}

final class Hemog
{
    /** Where `vendor/bin/hemog-install` puts the engine. */
    public const ENGINE = __DIR__ . '/../bin/hemog';
    private const FONT = __DIR__ . '/../../python/hemog/fonts/Geist-Bold.ttf';
    private const FONT_REGULAR = __DIR__ . '/../../python/hemog/fonts/Geist-Regular.ttf';

    /**
     * A design made in the editor: the template at $path, and the brand saved beside it, in card.json for card.html.
     */
    public static function load(string $path): Design
    {
        $template = file_get_contents($path);
        if ($template === false) {
            throw new \ValueError("no template at $path");
        }
        $beside = preg_replace('/\.[^.\/]*$/', '', $path) . '.json';
        $brand = is_file($beside) ? json_decode((string) file_get_contents($beside), true, 512, JSON_THROW_ON_ERROR)['brand'] ?? [] : [];
        foreach (['font', 'fontRegular', 'logo', 'backdrop'] as $name) {
            if (!empty($brand[$name])) {
                $brand[$name] = (string) file_get_contents(\dirname($path) . '/' . $brand[$name]);
            }
        }

        return new Design($template, new Brand(...array_filter($brand)));
    }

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

        return self::draw($title, $items, ['shape' => $shape], [], [], $brand, $quality, $threads, $timeout, $engine);
    }

    /**
     * A card of your own design.
     *
     * @param string               $template the HTML itself, not a path
     * @param iterable<Item>       $items
     * @param array<string, mixed> $data     more names for the template; images as Image, at the top level
     */
    public static function render(
        string $template,
        string $title = '',
        iterable $items = [],
        array $data = [],
        Brand $brand = new Brand(),
        int $quality = 85,
        int $threads = 4,
        float $timeout = 10,
        string $engine = self::ENGINE,
    ): Card {
        if ($template === '') {
            throw new \ValueError('the template must be the HTML text, not empty');
        }
        $images = [];
        $values = static function (array $data) use (&$images): array {
            foreach ($data as $name => $value) {
                if ($value instanceof Image) {
                    $data[$name] = 'image:' . \count($images);
                    $images[] = $value->bytes;
                }
            }

            return $data;
        };
        $data = $values($data);
        $items = array_map(
            static fn (Item $item): Item => new Item($item->photo, $item->title, $item->badge, $values($item->data)),
            \is_array($items) ? $items : iterator_to_array($items, false),
        );
        $regular = [$brand->fontRegular, (string) file_get_contents(self::FONT_REGULAR)];
        // an empty array would be encoded as a list
        $drawn = ['template' => $template, 'data' => (object) $data];

        return self::draw($title, $items, $drawn, $regular, $images, $brand, $quality, $threads, $timeout, $engine);
    }

    /**
     * Runs the engine on one card.
     *
     * @param iterable<Item>       $items
     * @param array<string, mixed> $drawn   what to draw: the wall's shape, or a template and its data
     * @param string[]             $regular the parts between the backdrop and the photos
     * @param string[]             $images  the parts after the photos
     */
    private static function draw(
        string $title,
        iterable $items,
        array $drawn,
        array $regular,
        array $images,
        Brand $brand,
        int $quality,
        int $threads,
        float $timeout,
        string $engine,
    ): Card {
        if (!is_executable($engine)) {
            throw new RenderError("no engine at $engine: run vendor/bin/hemog-install");
        }
        // files instead of pipes: neither side can block the other
        [$input, $output, $errors] = [tmpfile(), tmpfile(), tmpfile()];
        if (!$input || !$output || !$errors) {
            throw new RenderError('no temporary files');
        }
        self::writeFrame($input, $title, $items, $drawn, $regular, $images, $brand, $quality);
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

        $warnings = array_values(array_filter(explode("\n", self::read($errors))));

        return new Card(self::read($output), $status['exitcode'] === 0, $warnings);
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
     * @param resource             $stream
     * @param iterable<Item>       $items
     * @param array<string, mixed> $drawn
     * @param string[]             $regular
     * @param string[]             $images
     */
    private static function writeFrame($stream, string $title, iterable $items, array $drawn, array $regular, array $images, Brand $brand, int $quality): void
    {
        $labels = $photos = [];
        foreach ($items as $item) {
            $labels[] = ['title' => $item->title, 'badge' => $item->badge] + (isset($drawn['template']) ? $item->data : []);
            $photos[] = $item->photo;
        }
        $card = json_encode(['title' => $title] + $drawn + [
            'quality' => $quality,
            'background' => $brand->background,
            'text' => $brand->text,
            'accent' => $brand->accent,
            'items' => $labels,
        ], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
        $font = (string) file_get_contents(self::FONT);
        foreach ([$card, $brand->font, $font, $brand->logo, $brand->backdrop, ...$regular, ...$photos, ...$images] as $part) {
            fwrite($stream, pack('V', \strlen($part)));
            fwrite($stream, $part);
        }
    }
}
