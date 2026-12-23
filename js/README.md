<h1><img src="https://raw.githubusercontent.com/B0redDev/hemog/main/wordpress/.wordpress-org/banner-1544x500.png" alt="hemog: share images full of your photos"></h1>

![A black card titled “The best trips of the year” in large condensed letters, beside a tilted wall of travel photos printed in dots, each with its title and score](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/wall.jpg)

Photo-rich Open Graph images, fast: a title and some photos in, a 1200×630 JPEG with a tilted wall of them out. The engine is written in [Blood](https://github.com/anomalyco/blood) and compiled to WebAssembly, with no dependencies.

```ts
// Astro: src/pages/og.jpg.ts
import { card } from "hemog/astro";
import { posts } from "../posts";

export const GET = card(() => ({
  title: "Latest posts",
  items: posts.map(({ cover, title }) => ({ photo: cover, title })),
}));
```

```js
// EmDash: astro.config.mjs. Every page without a social image gets a card.
import { hemog } from "hemog/emdash";

emdash({ plugins: [hemog({ brand: { logo: "src/logo.svg" } })] });
```

```js
// anywhere else
import { wall } from "hemog";

const { jpeg, complete } = await wall("Latest reviews", [{ photo: bytes, title: "Stage Tour", badge: 7.5 }]);
```

## Your own design

`render` draws a card from HTML and CSS, the text itself rather than a path:

```js
import { render } from "hemog";

const template = `<style>
  body { display: flex; flex-direction: column; justify-content: flex-end; gap: 16px; padding: 64px; background: var(--background) }
  h1 { font-size: 72px; line-clamp: 3; --min-font-size: 44px; color: var(--text) }
  p { font-size: 30px; color: var(--accent) }
</style>
<h1>{{title}}</h1>
{{#author}}<p>{{author}}</p>{{/author}}`;

const { jpeg } = await render(template, { title: "Hello", data: { author: "Ada Lovelace" } });
```

Templates take a small part of HTML and CSS, and anything outside it is an error that names it. To design one by clicking on the card, or to write it with the whole list of what it can use at hand:

```sh
npx hemog preview card.html   # --port 4400
```

`npx hemog render card.html` draws it to `card.jpg` without the editor, with its difficult cases beside it, and says what is wrong with the design.

The editor saves `card.html`, and `card.json` beside it with your colors, logo and font. `load` reads both, where there is a file system:

```js
import { load } from "hemog/node";

const { template, brand } = load("card.html");
const { jpeg, complete, warnings } = await render(template, { brand, title: "Hello" });
```

`warnings` says what the card could not show, such as a name without a value.

In Astro, return `...load("src/card.html")` and `data` from `card` (on Cloudflare, `import template from "../card.html?raw"`); images in `data` can be imported ones, URLs or bytes. In EmDash, `hemog({ template: "src/card.html" })` takes a path and reads `card.json` too, and the template sees `{{site}}`, `{{date}}`, `{{author}}` and `{{entry}}`.

`brand.font` is the bold font and `brand.fontRegular` the one of a template's regular text.

Experimental: Blood is pre-alpha. Brands, limits, speed and the Python package are in the [main README](https://github.com/B0redDev/hemog#readme).

MIT. The bundled Geist font is under the SIL Open Font License (`dist/Geist-OFL.txt`).
