# hemog 🩸

![A card titled “The best trips of the year” beside a tilted wall of travel photos, each with its title and score](https://raw.githubusercontent.com/B0redDev/hemog/main/docs/wall.jpg)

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

Experimental: Blood is pre-alpha. Brands, limits, speed and the Python package are in the [main README](https://github.com/B0redDev/hemog#readme).

MIT. The bundled Geist font is under the SIL Open Font License (`dist/Geist-OFL.txt`).
