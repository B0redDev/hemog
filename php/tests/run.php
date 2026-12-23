<?php

// php php/tests/run.php, after php/hemog-install

declare(strict_types=1);

use Hemog\{Brand, Hemog, Image, Item, RenderError};

require __DIR__ . '/../src/hemog.php';

function check(string $what, bool $ok): void
{
    echo $ok ? "ok   $what\n" : "FAIL $what\n";
    $ok || exit(1);
}

/** @param class-string<Throwable> $class */
function refused(string $what, string $class, string $reason, callable $act): void
{
    try {
        $act();
    } catch (Throwable $error) {
        check($what, $error instanceof $class && str_contains($error->getMessage(), $reason));

        return;
    }
    check($what, false);
}

$photo = Hemog::wall('Photo', [], brand: new Brand(background: '#3366cc'))->jpeg;
$card = Hemog::wall('Latest reviews', [new Item($photo, 'Perché l’eredità', '8.5')], shape: 'landscape');
check('draws a card', $card->complete && array_slice(getimagesizefromstring($card->jpeg), 0, 3) === [1200, 630, IMAGETYPE_JPEG]);
foreach (['', 'not an image', substr($photo, 0, 5000)] as $bad) {
    $card = Hemog::wall('Reviews', [new Item($bad), new Item($photo)]);
    check('a broken photo leaves the card incomplete', !$card->complete && getimagesizefromstring($card->jpeg) !== false);
}
check('large input', Hemog::wall('Many', array_fill(0, 12, new Item($photo . str_repeat("\0", 5_000_000))))->complete);
check('invalid UTF-8', Hemog::wall("caf\xe9", [])->complete);
$template = '<style>img { width: 300px } h1 { font-size: 72px; color: var(--text) }</style><h1>{{title}}, {{by}}</h1><img src="{{face}}">';
$card = Hemog::render($template, 'Reviews', [new Item($photo)], ['by' => 'Ada', 'face' => new Image($photo)]);
check('draws a template', $card->complete && array_slice(getimagesizefromstring($card->jpeg), 0, 3) === [1200, 630, IMAGETYPE_JPEG]);
$face = '<img src="{{face}}" style="width: 90px; height: 90px">';
$items = [new Item($photo, 'One', data: ['topic' => 'Zelda', 'title' => 'no', 'face' => new Image($photo)])];
$card = Hemog::render("{{#items}}<p>{{topic}} {{title}}</p>$face{{/items}}", items: $items);
check('an item shows what else it has', $card->jpeg === Hemog::render("<p>Zelda One</p>$face", items: [new Item($photo)], data: ['face' => new Image($photo)])->jpeg);
check('HTML in a value is harmless', Hemog::render('<h1>{{title}}</h1>', '</h1><span class="x">&')->complete);
refused('a bad template', RenderError::class, 'span', fn () => Hemog::render('<span>x</span>'));
refused('an empty template', ValueError::class, 'template', fn () => Hemog::render(''));
refused('a bad color', RenderError::class, 'color', fn () => Hemog::wall('x', [], brand: new Brand(accent: 'red')));
refused('a bad shape', ValueError::class, 'shape', fn () => Hemog::wall('x', [], shape: 'round'));
refused('a timeout', RenderError::class, 'timed out', fn () => Hemog::wall('x', [], timeout: 0));
refused('no engine', RenderError::class, 'hemog-install', fn () => Hemog::wall('x', [], engine: '/nowhere'));
