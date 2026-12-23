import type { APIContext, APIRoute, ImageMetadata } from "astro";
import type { Item, Options } from "hemog";

/** An imported image, a URL (absolute, or a path on the site), or the encoded bytes. */
type Photo = ImageMetadata | URL | string | Uint8Array | ArrayBuffer;

export interface CardDescription extends Options {
  title: string;
  items: Iterable<Item<Photo>>;
  /** The HTML and CSS of the card, as text: `import template from "../card.html?raw"`. Without it, the wall is drawn. */
  template?: string;
  /** What the template shows as `{{name}}`. Imported images, URLs and bytes are read and become images. */
  data?: Record<string, unknown>;
}

/** An endpoint that draws the card `describe` returns. */
export function card(describe: (context: APIContext) => CardDescription | Promise<CardDescription>): APIRoute;
