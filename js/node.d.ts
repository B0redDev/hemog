import type { Brand } from "hemog";

/**
 * A design made in the editor: the template at `path`, and the brand saved beside it, in `card.json` for `card.html`.
 * `const { template, brand } = load("card.html")`, then `render(template, { title, items, data, brand })`.
 */
export function load(path: string | URL): { template: string; brand: Brand };
