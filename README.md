# hemog 🩸

Photo-rich Open Graph images, fast. Short for *hem-OG-lobin*: it carries OG images to every organ of your site.

You give it a title and some photos; it gives you a 1200×630 JPEG with a tilted wall of them, your logo and your colors. The engine is written in [Blood](https://github.com/anomalyco/blood) and runs as a native program from Python and as WebAssembly from JavaScript, with the same bytes out of both. No browser, no external service.

> **Experimental.** Blood is pre-alpha and its image decoders are young. Each card is drawn in its own process or WebAssembly instance, so a photo that crashes the engine costs you one card, not your server.

```sh
pip install hemog   # Python 3.10+, Linux x86-64
npm install hemog   # Node 20+, Cloudflare Workers
composer require b0reddev/hemog && vendor/bin/hemog-install   # PHP 8.1+, Linux x86-64
```

For WordPress, download [hemog-wordpress.zip](https://github.com/B0redDev/hemog/releases/latest/download/hemog-wordpress.zip).

## Python

```python
from pathlib import Path

from hemog import Brand, Item, wall

card = wall(
    "Latest reviews",
    [Item(Path("cover.jpg").read_bytes(), title="Stage Tour", badge="7.5")],
    brand=Brand(accent="#fa4b2a", logo=Path("logo.svg").read_bytes()),
)
Path("card.jpg").write_bytes(card.jpeg)
```

`shape="landscape"` draws 16:9 boxes, for videos. `card.complete` is false when a photo was missing or broken: cache that card briefly and draw it again later. Unusable input, a crash or a timeout raises `RenderError`.

## Django

```python
# settings.py
INSTALLED_APPS = [..., "hemog.django"]
HEMOG = {"accent": "#fa4b2a", "logo": BASE_DIR / "static/logo.svg", "font": BASE_DIR / "static/Brand-Bold.ttf"}

# urls.py
urlpatterns = [..., path("og/", include("hemog.django.urls"))]
```

```django
{% load hemog %}
<meta property="og:image" content="{% og_image "Latest reviews" items %}">
```

`items` are dicts or objects with `photo` (an image field or a storage name), `title` and `badge`. The URL is signed and holds everything drawn, so nobody can make your server draw something else, and new content or a new brand gets a new URL. Put a cache in front: complete cards are served as immutable.

## Astro

```ts
// src/pages/og.jpg.ts
import { card } from "hemog/astro";
import { posts } from "../posts";

export const GET = card(() => ({
  title: "Latest posts",
  items: posts.map(({ cover, title }) => ({ photo: cover, title })),
  brand: { accent: "#fa4b2a" },
}));
```

Then `<meta property="og:image" content={new URL("/og.jpg", Astro.site)} />`. A `photo` is an imported image, a URL or the encoded bytes. It works in static builds and on demand; for a card per page, add `getStaticPaths` to a `[slug].jpg.ts` and read `params` in the function. There is a whole site in [`examples/astro`](https://github.com/B0redDev/hemog/tree/main/examples/astro).

On Cloudflare, prefer static builds. Drawing on demand, which the EmDash plugin does, takes more CPU time than the free plan allows, and a Worker's 128 MB of memory is tight for photos much larger than 1920×1080.

## EmDash

```js
// astro.config.mjs
import { hemog } from "hemog/emdash";

emdash({ plugins: [hemog({ brand: { logo: "src/logo.svg", accent: "#fa4b2a" } })] });
```

Every page without a social image gets a card: a post or a page has its own title over its photo and the latest ones, and the home page and the archives have the site's name over the latest posts. An image chosen in the SEO panel, or passed by the theme, always wins. The layout must render `<EmDashHead>`, as EmDash's templates do.

`collections` says where the photos of the site's card come from, `["posts"]` by default. Photos must be JPEG, PNG, WebP or GIF, up to 8 MB, in the site's own media library. What a card says comes from published entries, never from its URL. The card replaces the default social image of the site settings.

## WordPress

Upload the zip in Plugins → Add New → Upload Plugin. Posts and pages without a featured image, the home page and the archives get a card, with your Site Logo and the colors chosen in Settings → hemog. Images set in your SEO plugin always win.

Many hosts don't let PHP run programs, so the browser of whoever is in the admin draws the cards in the background, a few seconds after publishing, and stores them as JPEG files. A site with old posts catches up 20 cards at a time while an administrator or an editor has the admin open.

## PHP

```php
use Hemog\{Brand, Hemog, Item};

$card = Hemog::wall(
    'Latest reviews',
    [new Item(file_get_contents('cover.jpg'), title: 'Stage Tour', badge: '7.5')],
    brand: new Brand(accent: '#fa4b2a', logo: file_get_contents('logo.svg')),
);
file_put_contents('card.jpg', $card->jpeg);
```

It runs the native engine, so the server must allow `proc_open`. `hemog-install` downloads that engine and checks it; run it again after an update. Keep the cards you draw: a cache or a file is enough.

## JavaScript

```js
import { wall } from "hemog";

const { jpeg, complete } = await wall("Latest reviews", [{ photo: bytes, title: "Stage Tour", badge: 7.5 }], {
  shape: "portrait",
  brand: { accent: "#fa4b2a", logo: logoBytes },
});
```

It has no dependencies.

## Speed

Twelve new photos to a finished JPEG, against [Takumi](https://github.com/kane50613/takumi) 2 through `takumi-py`. Median of 9 runs on a 16-thread AMD CPU:

| Photos | takumi-py | hemog, 1 thread | hemog, 4 threads | hemog, WebAssembly |
|---|---|---|---|---|
| 800×450 | 104 ms | 63 ms | 35 ms | 137 ms |
| 1920×1080 | 205 ms | 112 ms | 57 ms | 277 ms |
| 3840×2160 | 512 ms | 282 ms | 140 ms | 749 ms |

WebAssembly has one thread, and was measured in Node 26.

Takumi lays out any HTML and CSS; hemog draws one design. These are photos neither has seen before: when the same ones come back, Takumi reuses the decoded pixels and can beat hemog on one thread. Run it yourself with `uv run --group bench python bench/bench.py`.

## Limits

- One template, the wall, and JPEG output only.
- Fonts must be static TrueType (`.ttf`). No kerning, ligatures, emoji or right-to-left text; characters that neither your font nor the bundled Geist has are skipped.
- SVG logos can't use `<text>`, masks, clip paths or radial gradients.
- The Python wheels and the PHP engine target Linux x86-64 with AVX2 and glibc 2.34 or later. The macOS arm64 build is untested.

## Development

Building needs Blood 0.0.19 and Clang.

```sh
uv sync                              # compiles the engine
uv run pytest
cd engine && BLOOD_CPU=generic blood test   # generic works around a linker bug in Blood's development builds
```

```sh
cd js && npm run build && npm test   # also needs uv, which brings the WebAssembly linker
```

```sh
php php/hemog-install && php php/tests/run.php
wordpress/build.sh                           # packs dist/hemog-wordpress.zip, after the JavaScript build
wp eval-file wordpress/tests.php             # on a throwaway site with the plugin active
```

`engine/` is the Blood program: it turns a frame of length-prefixed parts (`engine/card.blood`) into a JPEG, in parallel from `main.blood` and on one thread from `wasm.blood`. `python/`, `js/`, `php/` and `wordpress/` are thin wrappers around it.

MIT, except the WordPress plugin in `wordpress/`, which is GPL-2.0-or-later. The bundled Geist font is under the [SIL Open Font License](https://github.com/B0redDev/hemog/blob/main/python/hemog/fonts/OFL.txt).
