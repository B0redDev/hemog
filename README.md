<h1><img src="https://raw.githubusercontent.com/B0redDev/hemog/main/wordpress/.wordpress-org/banner-1544x500.png" alt="hemog: share images full of your photos"></h1>

**Social cards filled with your photos, instead of a title on a gradient.** Short for *hem-OG-lobin*: it carries Open Graph images to every organ of your site.

![A black card titled “The best trips of the year” in large condensed letters, beside a tilted wall of travel photos printed in dots, each with its title and score](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/wall.jpg)

Give it a title and some photos, and it draws a 1200×630 JPEG with your logo, font and colors. Or design your own.

- **Fast.** Twelve full HD photos become a card in 57 ms on four threads. [See the numbers](#speed).
- **Yours.** [Design your card](#templates) by clicking on it, or write it in HTML and CSS.
- **Works where your site does.** WordPress, EmDash, Astro, Django, or plain PHP, Python and JavaScript, Cloudflare Workers included.
- **Nothing to run or pay for.** No headless browser, no external service, no account.
- **One engine everywhere.** It is written in [Blood](https://github.com/anomalyco/blood) and runs as a native program or as WebAssembly, so the same card looks the same on every platform.

| Wide photos, for videos | No titles, for one post |
|---|---|
| ![A red card titled “New videos every Friday”, beside a wall of 16:9 photos printed in black dots](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/landscape.jpg) | ![A black card titled “How to pack for two weeks in one small bag”, beside a wall of photos printed in red dots](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/post.jpg) |

> **Experimental.** Blood is pre-alpha and its image decoders are young. Each card is drawn in its own process or WebAssembly instance, so a photo that crashes the engine costs you one card, not your server.

## Try it

With Node 20 or later, and no photo or logo of your own needed:

```sh
npx hemog preview card.html
```

It opens the [editor](#templates) at the address it prints. When you like the card, **Use it…** gives you the code for your site.

### With a coding agent

Ask it for a card made with hemog that looks like your site. There is nothing to install for it: `npx hemog --help` says where the guide and the templates are, and [`npx hemog render card.html`](#templates) draws the card, with a very long title and without a photo too, and lists what is wrong with it.

## Pick your platform

| | Install | You write |
|---|---|---|
| [WordPress](#wordpress) | [Download the zip](https://github.com/B0redDev/hemog/releases/latest/download/hemog-wordpress.zip) | Nothing |
| [EmDash](#emdash) | `npm install hemog` | One line of config |
| [Astro](#astro) | `npm install hemog` | One endpoint |
| [Django](#django) | `pip install hemog` | A setting, a URL and a template tag |
| [Python](#python) | `pip install hemog` | A function call |
| [JavaScript](#javascript) | `npm install hemog` | A function call |
| [Next.js, Nuxt, SvelteKit](#nextjs-nuxt-sveltekit-and-tanstack-start) | `npm install hemog` | One route |
| [TanStack Start](#nextjs-nuxt-sveltekit-and-tanstack-start) | `npm install hemog` | One script, or one route |
| [PHP](#php) | `composer require b0reddev/hemog`<br>`vendor/bin/hemog-install` | A function call |

Python (3.10+) and PHP (8.1+) run the native engine, for [Linux and macOS](#limits). The npm package runs WebAssembly in Node 20+ and Cloudflare Workers, and the WordPress plugin runs it in your browser.

## Templates

Design a card in the editor, and use the file it saves on any platform:

```sh
npx hemog preview card.html
```

![The editor: the elements of the card on the left, the card in the middle with its title chosen, its controls on the right, and below the same card with a short title, a very long one, without a photo and with only a title](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/editor.webp)

Drag anything on the card to move it, and its squares to resize it: the rest stays where it is. It snaps to the margins, to the middle and to what is beside it, and holds on to the nearest corner, so that a longer title grows away from the edge instead of over it. The list on the left changes what is over what. Below the card, the same design with a very long title, without a photo and with nothing but a title shows whether it holds up. **Try with…** has a field for every name in the template, so that you see the card with your own content, one value at a time or pasted as JSON. A name of your own, such as `platform`, goes on the card as you add it. Every change is written in the code, which stays clean enough to edit by hand, there or in your own editor.

To see a card without the editor, or from a script:

```sh
npx hemog render card.html
```

It writes `card.jpg`, and `card-cases.jpg` with the same difficult cases. It also says what is wrong with the design: text that is cut, leaves the card, covers other text or can hardly be read, and names that hold nothing.

**Save** writes `card.html`, and beside it `card.json` with your colors, logo and font, so that your site draws the card you saw. Keep the files together. **Use it…** has the code for each platform, with the names of your template already in it, and says which of them a platform can't fill.

| `cover.html` | `article.html` |
|---|---|
| ![A photo of a classic car printed in dots, with a red tag, the title, the logo and the site's name under it](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/cover.jpg) | ![The title, author and date on a light background, with a photo printed in red dots on the right](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/article.jpg) |

| `poster.html` | `words.html` |
|---|---|
| ![A red poster with a photo of a concert printed in black dots, the title in capitals under it](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/poster.jpg) | ![Red dots falling from the top of a black card, with a tag and a very large title](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/words.jpg) |

| `showcase.html` | `review.html` |
|---|---|
| ![A black card with a fine grid of dots: the title on the left, and a picture of an app leaning in from the right with a hard red shadow](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/showcase.jpg) | ![A light card with thin slanted lines: the cover of a book like a tilted print with a red shadow, its score in a red disc, and the title beside it](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/review.jpg) |

The cards at the top of this page are `wall.html` with a larger title, the [Anton](https://fonts.google.com/specimen/Anton) font and three colors. The dots are `--dither`, one line of CSS: remove it and the photos are as you took them. [DESIGN.md](https://github.com/B0redDev/hemog/blob/main/DESIGN.md) says how hemog looks and why, for people and for coding agents.

A template is HTML and CSS, with names in double braces where your content goes:

```html
<style>
  body { display: flex; align-items: center; gap: 56px; padding: 72px; background: var(--background) }
  img { width: 340px; height: 340px; border-radius: 50% }
  .text { flex: 1 }
  h1 { font-size: 72px; line-height: 1.1; line-clamp: 3; --min-font-size: 44px }
  p { margin: 20px 0 0; font-size: 30px; color: var(--accent) }
</style>
{{#cover}}<img src="{{cover}}">{{/cover}}
<div class="text">
  <h1>{{title}}</h1>
  {{#author}}<p>{{author}}</p>{{/author}}
</div>
```

The [seven templates](https://github.com/B0redDev/hemog/tree/main/js/templates) that the editor starts from are files too. To use yours:

| | |
|---|---|
| WordPress | **Settings → hemog → Import a design**, with a live preview of your posts |
| EmDash | `hemog({ template: "src/card.html" })` |
| Django | `HEMOG = {"template": BASE_DIR / "card.html"}`, and `{% og_image post.title items author=post.author %}` |
| Astro | `const design = load("src/card.html")` from `hemog/node`, then `card(() => ({ ...design, title, items, data }))` |
| JavaScript | `const { template, brand } = load("card.html")` from `hemog/node`, then `await render(template, { brand, title, items, data })` |
| Python | `design = load("card.html")`, then `render(design.template, title, items, data={"author": "Ada"}, brand=design.brand)` |
| PHP | `$design = Hemog::load('card.html')`, then `Hemog::render($design->template, $title, $items, ['author' => 'Ada'], $design->brand)` |

EmDash and Django read `card.json` by themselves, and what you set there wins over it. `load` needs a file system: on Cloudflare, import the template with `?raw` and pass the brand yourself.

It is a small part of HTML and CSS on purpose, and it comes out very close to what a browser shows. Anything outside it is an error that names the culprit. What your content can't show is in the card's [`warnings`](#when-something-goes-wrong).

### Names

- `{{title}}`, and `{{cover}}`, the first photo that can be read.
- `{{#items}}…{{/items}}` repeats for every item, with its `{{title}}`, `{{badge}}` and `{{photo}}`. `{{items.0.photo}}` picks one. An item can have any other name too, such as `{{topic}}`: see below.
- `{{logo}}` and `{{backdrop}}`, from the brand.
- Everything you pass in `data`. Bytes there are images: `<img src="{{avatar}}">`. PHP wraps them in `new Image($bytes)`; Django's tag takes only text.
- What else an item has: `{ photo, title, topic: "Travel" }` in JavaScript and Astro, `Item(photo, title, data={"topic": "Travel"})` in Python and PHP (`data: ['topic' => 'Travel']`), and a `data` in each item in Django, whose signed URLs can be read by anyone.
- WordPress adds `site`, and for posts `author`, `date`, `category` and `excerpt`. EmDash adds `site`, and for entries `author` and `date`. Django adds `site` when `HEMOG` has it.

`{{#name}}…{{/name}}` repeats for each element of any list, `{{.}}` when it is a plain one. It also shows its inside only when there is a value, and `{{^name}}…{{/name}}` only when there isn't. What a name holds is always text, never HTML.

### HTML and CSS

- **Elements:** `div`, `section`, `article`, `header`, `footer`, `main`, `p`, `h1` to `h6`, `img`, and `<hemog-wall>`, the tilted wall of the items' photos (`shape="landscape"` for videos). None has margins, and only headings are bold. Inside a line, `span`, `b` and `strong` give some words another `color`, `font-weight` or `text-transform`: `<h1>Made <span class="red">fast</span></h1>`.
- **Layout:** `display` (`block`, `flex`), `flex-direction`, `justify-content`, `align-items`, `gap`, `flex` (a number), `width`, `height`, `padding`, `margin`, `position` (`relative`, `absolute`), `top`, `right`, `bottom`, `left`, `inset`, `overflow`.
- **Looks:** `background` (a color or a `linear-gradient`), `background-color`, `border-radius`, `color`.
- **Edges:** `border: 6px solid var(--accent)`, on all four sides, and one `box-shadow`, such as `0 20px 60px rgba(0, 0, 0, 0.5)`.
- **Patterns:** `--pattern: dots 32px var(--accent)` over any background: `dots`, `grid`, `lines`, `checks` or `crosses`, how far apart, and a color. A second length is how thick they are: `grid 60px 1px rgba(255, 255, 255, 0.2)`.
- **Turning:** `transform: rotate(-6deg)`, or in perspective `transform: perspective(1000px) rotateX(20deg) rotateY(-20deg)`. What is in the element turns with it.
- **Dots:** `--dither: 4px` prints an `img`, a gradient or the wall in square dots of that size. The ink of a photo is its `color`: `color: var(--accent); --dither: 4px` is a photo in your accent color. A light ink draws the light parts and a dark one the dark parts, compared with the image's own `background` or else the card's. Leave it out for the photo as it is.
- **Text:** `font-size`, `font-weight` (400, 700), `line-height`, `letter-spacing` (`-0.03em`, or px), `text-align`, `text-transform`, `line-clamp`. With `--min-font-size`, text shrinks down to that size to fit its `line-clamp`, its `height`, the column it is in and its longest word, and only then is cut.
- **Selectors:** tags, `.classes`, `#ids`, combined, nested with a space or `>`, in lists.
- **Units:** `px`, and `%` for `width`, `height` and `border-radius`.
- **Colors:** `#rgb`, `#rrggbb`, `#rrggbbaa`, `rgba()`, `white`, `black`, `transparent`, and the brand's `var(--background)`, `var(--text)` and `var(--accent)`.

Later elements go over earlier ones. An `img` fills its box, cropped around its middle: `object-position: 50% 20%`, or `top`, keeps another part, such as the face in a portrait. Names don't work inside `<style>`: use a `style` attribute, as in `style="object-position: {{focus}}"` for a part that your site knows.

## WordPress

1. Download [hemog-wordpress.zip](https://github.com/B0redDev/hemog/releases/latest/download/hemog-wordpress.zip).
2. Upload it in **Plugins → Add New → Upload Plugin** and activate it.
3. Choose your colors in **Settings → hemog**, or import [a design of your own](#templates). The logo is your theme's Site Logo.

| Page | Image |
|---|---|
| Any page your SEO plugin gives an image | That one, always |
| A post or page with a featured image | Its featured image, or a card with it on when you turn that on in the settings |
| A post or page without one | A card with its title over your latest photos. Until it is drawn, the site's card |
| Home page, archives, search | A card with the site's name over your latest posts |

Many hosts don't let PHP run programs, so your browser draws the cards in the background while you are in the admin, usually a few seconds after you publish. Authors draw those of their own posts; administrators and editors draw all of them, 20 old posts at a time, or all at once with **Draw all now** in the settings. A card drawn while a photo was missing is drawn again later. They are stored as ordinary JPEG files in `wp-content/uploads/hemog`, which keep their names when they change.

It needs WordPress 6.5 and PHP 7.4, and was tested with Yoast SEO, Rank Math, All in One SEO, SEOPress, The SEO Framework and Slim SEO. If you use a page cache, empty it once after installing.

## EmDash

```js
// astro.config.mjs
import { hemog } from "hemog/emdash";

emdash({ plugins: [hemog({ brand: { logo: "src/logo.svg", accent: "#fa4b2a" } })] });
```

Every page without a social image gets a card: entries have their own title, over their own photo and the latest ones; the home page and the archives have the site's name over the latest posts. An image chosen in the SEO panel, or passed by the theme, always wins.

- The layout must render `<EmDashHead>`, as EmDash's templates do.
- `collections` says where the photos of the site's card come from. The default is `["posts"]`.
- Photos must be JPEG, PNG, WebP or GIF, up to 8 MB, in the site's own media library.
- The card takes the place of the default social image in the site settings.
- Text comes only from published entries, never from the URL: nobody can put their own words on your cards.

Cards are drawn on demand, so [Cloudflare's limits](#on-cloudflare) apply.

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

```astro
<meta property="og:image" content={new URL("/og.jpg", Astro.site)} />
```

A `photo` is an imported image, a URL or the encoded bytes. It works in static builds and on demand. For a card per page, add `getStaticPaths` to a `[slug].jpg.ts` and read `params` in the function. There is a whole site in [`examples/astro`](https://github.com/B0redDev/hemog/tree/main/examples/astro).

### On Cloudflare

Prefer static builds. Drawing on demand takes more CPU time than the free plan allows, and a Worker's 128 MB of memory is tight for photos much larger than 1920×1080.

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

`items` are dicts or objects with `photo` (an image field or a storage name), `title` and `badge`. Add `shape="landscape"` for videos.

The URL is signed and holds everything drawn, so nobody can make your server draw something else, and new content or a new brand gets a new URL. Put a cache in front: complete cards are served as immutable.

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

## JavaScript

```js
// card.mjs
import { readFile, writeFile } from "node:fs/promises";
import { wall } from "hemog";

const card = await wall(
  "Latest reviews",
  [{ photo: await readFile("cover.jpg"), title: "Stage Tour", badge: 7.5 }],
  { brand: { accent: "#fa4b2a", logo: await readFile("logo.svg") } },
);
await writeFile("card.jpg", card.jpeg);
```

The package has no dependencies and includes its types.

## Next.js, Nuxt, SvelteKit and TanStack Start

The card of each post is drawn while the site is built. All four take a design made in the editor, `card.html` with its `card.json`, in the project's folder, and `posts` is your own list. Tried with Next.js 16.5, Nuxt 4.2, SvelteKit 3.7 and TanStack Start 1.170.

**Next.js** finds the file by its name and writes the tags by itself. Set `metadataBase` in your layout.

```js
// app/blog/[slug]/opengraph-image.js
import { readFile } from "node:fs/promises";
import { render } from "hemog";
import { load } from "hemog/node";
import { posts } from "../../posts";

export const size = { width: 1200, height: 630 };
export const contentType = "image/jpeg";
export const generateStaticParams = () => posts.map(({ slug }) => ({ slug }));

export default async function Image({ params }) {
  const { slug } = await params;
  const post = posts.find((post) => post.slug === slug);
  const { template, brand } = load("card.html");
  const { jpeg } = await render(template, {
    brand,
    title: post.title,
    items: [{ photo: await readFile(`public${post.cover}`) }],
    data: { author: post.author },
  });
  return new Response(jpeg, { headers: { "Content-Type": contentType } });
}
```

**Nuxt** needs to be told which cards to draw. The page has `useSeoMeta({ ogImage: "https://example.com/og/my-post.jpg" })`.

```ts
// nuxt.config.ts
import { posts } from "./shared/posts";

export default defineNuxtConfig({
  nitro: { prerender: { routes: posts.map(({ slug }) => `/og/${slug}.jpg`) } },
});
```

```ts
// server/routes/og/[slug].ts
import { readFile } from "node:fs/promises";
import { render } from "hemog";
import { load } from "hemog/node";
import { posts } from "../../../shared/posts";

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, "slug")?.replace(".jpg", "");
  const post = posts.find((post) => post.slug === slug);
  if (!post) throw createError({ statusCode: 404 });
  const { template, brand } = load("card.html");
  const { jpeg } = await render(template, {
    brand,
    title: post.title,
    items: [{ photo: await readFile(`public${post.cover}`) }],
    data: { author: post.author },
  });
  setHeader(event, "Content-Type", "image/jpeg");
  return jpeg;
});
```

**SvelteKit** has the tag in the page's `<svelte:head>`: `<meta property="og:image" content="https://example.com/og/{slug}.jpg" />`.

```js
// src/routes/og/[slug].jpg/+server.js
import { readFile } from "node:fs/promises";
import { render } from "hemog";
import { load } from "hemog/node";
import { posts } from "../../../lib/posts.js";

export const prerender = true;
export const entries = () => posts.map(({ slug }) => ({ slug }));

export async function GET({ params }) {
  const post = posts.find(({ slug }) => slug === params.slug);
  const { template, brand } = load("card.html");
  const { jpeg } = await render(template, {
    brand,
    title: post.title,
    items: [{ photo: await readFile(`static${post.cover}`) }],
    data: { author: post.author },
  });
  return new Response(jpeg, { headers: { "Content-Type": "image/jpeg" } });
}
```

**TanStack Start** spoils the images that a route draws while it prerenders ([its issue](https://github.com/TanStack/router/issues/8746)), so a script draws them first. Its build becomes `"build": "node cards.js && vite build"`, and a page has ``head: ({ params }) => ({ meta: [{ property: "og:image", content: `https://example.com/og/${params.slug}.jpg` }] })``.

```js
// cards.js
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { render } from "hemog";
import { load } from "hemog/node";
import { posts } from "./src/posts.js";

const { template, brand } = load("card.html");
await mkdir("public/og", { recursive: true });
for (const post of posts) {
  const { jpeg } = await render(template, {
    brand,
    title: post.title,
    items: [{ photo: await readFile(`public${post.cover}`) }],
    data: { author: post.author },
  });
  await writeFile(`public/og/${post.slug}.jpg`, jpeg);
}
```

A route that isn't prerendered works, and draws on demand:

```ts
// src/routes/og/$file.ts
import { readFile } from "node:fs/promises";
import { createFileRoute } from "@tanstack/react-router";
import { render } from "hemog";
import { load } from "hemog/node";
import { posts } from "../../posts.js";

export const Route = createFileRoute("/og/$file")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const post = posts.find(({ slug }) => `${slug}.jpg` === params.file);
        if (!post) return new Response(null, { status: 404 });
        const { template, brand } = load("card.html");
        const { jpeg } = await render(template, {
          brand,
          title: post.title,
          items: [{ photo: await readFile(`public${post.cover}`) }],
          data: { author: post.author },
        });
        return new Response(jpeg, { headers: { "Content-Type": "image/jpeg" } });
      },
    },
  },
});
```

To draw on demand, in any of the four, the deployed server needs those files too: `card.html`, `card.json`, the fonts and the photos.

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

The server must allow `proc_open`. `hemog-install` downloads the engine and checks its hash; run it again after every update.

## Options

`wall()` and `render()` take the same ones in Python, JavaScript and PHP:

| Option | Default | |
|---|---|---|
| `shape` | `"portrait"` | Only `wall()`: `"landscape"` draws 16:9 boxes, for videos |
| `quality` | `85` | JPEG quality, 1 to 100 |
| `threads` | `4` | Python and PHP only |
| `timeout` | `10` | Seconds; Python and PHP only |

The **brand** is what makes the cards yours. Every part is optional:

| Brand | Default | |
|---|---|---|
| `background` | `#0b0b0b` | |
| `text` | `#f5f5f5` | |
| `accent` | `#d90429` | The badges |
| `font` | Geist Bold | A `.ttf`, `.woff` or `.woff2`: a bold one, or a variable one, which is drawn at 700, and at 400 where a template has regular text |
| `font_regular` | Geist, or `font` | The regular weight, for templates. `fontRegular` in JavaScript and PHP |
| `logo` | | SVG, PNG, WebP or JPEG, drawn up to 520×64 |
| `backdrop` | | An image behind everything, 1200×630 |

Files are paths in Django and EmDash, and their contents everywhere else: a path there is an error.

**Photos** can be JPEG, PNG, WebP or GIF. The WordPress plugin also takes AVIF. Put the most important first: they get the best places. Twelve fill the largest wall, and a shorter list repeats at the edges.

**Keep the cards you draw**, in a file or a cache. The WordPress plugin does it for you.

### When something goes wrong

- **A photo is missing or broken:** it is left out, and `card.complete` is false. Keep that card briefly and draw it again later.
- **Something can't be shown:** the card is drawn without it, and `card.warnings` says what, such as `{{titel}} has no value` or `no font has 你好`. Django logs them as `hemog`, Astro and EmDash in their own logs, and the editor shows them under the card.
- **The input can't be used:** a mistake in the template, an unknown option, or a path where the contents of a file should be is an error that names it. So is a crash or a timeout, as a `RenderError`.

In Django, `manage.py check` draws a card and tells you what is wrong with `HEMOG` before a visitor finds out.

### When a network shows an old card

Social networks remember an image by its URL. WordPress, EmDash and Django give a changed card a new one. With a URL of your own, such as `/og.jpg`, change it when the card changes: `/og.jpg?v=2`. Then ask the network to look again, with [Facebook's debugger](https://developers.facebook.com/tools/debug/) or [LinkedIn's inspector](https://www.linkedin.com/post-inspector/).

## Speed

Twelve new photos to a finished JPEG, against [Takumi](https://github.com/kane50613/takumi) 2 through `takumi-py`. Median of 9 runs on a 16-thread AMD CPU:

| Photos | takumi-py | hemog, 1 thread | hemog, 4 threads | hemog, WebAssembly |
|---|---|---|---|---|
| 800×450 | 104 ms | 63 ms | 35 ms | 137 ms |
| 1920×1080 | 205 ms | 112 ms | 57 ms | 277 ms |
| 3840×2160 | 512 ms | 282 ms | 140 ms | 749 ms |

WebAssembly has one thread, and was measured in Node 26.

And a template with a title and one round photo, new each time:

| Photo | takumi-py | hemog, 1 thread |
|---|---|---|
| none | 13 ms | 4 ms |
| 800×450 | 17 ms | 8 ms |
| 1920×1080 | 23 ms | 13 ms |
| 3840×2160 | 53 ms | 45 ms |

hemog's times include starting its process. Takumi lays out far more HTML and CSS, and when the same photos come back it reuses the decoded pixels and can beat hemog on one thread. Run them yourself with `uv run --group bench python bench/bench.py` and `bench/template.py`.

## Limits

- Cards are 1200×630 JPEGs.
- Photos over 32 megapixels are left out.
- Fonts need TrueType outlines, not PostScript ones (`.otf`). Of a variable font only the weight changes. No ligatures, emoji or right-to-left text; characters that neither your font nor the bundled Geist has are skipped, with a warning.
- SVG logos can't use `<text>`, masks, clip paths or radial gradients.
- The native engine, for Python and PHP, runs on Linux with glibc 2.34 or later, so not Alpine, on x86-64 with AVX2 or on ARM, and on macOS 14 or later with Apple Silicon. On Windows, use the npm package.

## Development

Building needs Blood 0.0.19 and Clang.

```sh
uv sync                              # compiles the engine
uv run pytest
cd engine && BLOOD_CPU=generic blood test   # generic works around a linker bug in Blood's development builds
```

```sh
cd js && npm run build && npm test   # also needs uv, which brings the WebAssembly linker
npm run build:editor && npm run check   # in js/, the editor alone: TypeScript and Preact, in js/editor
```

```sh
php php/hemog-install && php php/tests/run.php
wordpress/build.sh                           # packs dist/hemog-wordpress.zip, after the JavaScript build
wp eval-file wordpress/tests.php             # on a throwaway site with the plugin active
```

[AGENTS.md](https://github.com/B0redDev/hemog/blob/main/AGENTS.md) has what a coding agent needs to work on hemog itself.

`engine/` is the Blood program: it turns a frame of length-prefixed parts (`engine/card.blood`) into a JPEG, in parallel from `main.blood` and on one thread from `wasm.blood`. A template goes through `html.blood`, `css.blood`, `layout.blood` and `template.blood`. `python/`, `js/`, `php/` and `wordpress/` are thin wrappers around it.

## License

MIT, except the WordPress plugin in `wordpress/`, which is GPL-2.0-or-later. The bundled Geist font is under the [SIL Open Font License](https://github.com/B0redDev/hemog/blob/main/python/hemog/fonts/OFL.txt). So are Anton and JetBrains Mono, which the editor uses. The photos in the example cards are from [Unsplash](https://unsplash.com), through [Lorem Picsum](https://picsum.photos).
