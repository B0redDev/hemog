import type { APIContext, APIRoute, ImageMetadata } from "astro";
import type { Item, Options } from "hemog";

/** An imported image, a URL (absolute, or a path on the site), or the encoded bytes. */
type Photo = ImageMetadata | URL | string | Uint8Array | ArrayBuffer;

export interface CardDescription extends Options {
  title: string;
  items: Iterable<Item<Photo>>;
}

/** An endpoint that draws the card `describe` returns. */
export function card(describe: (context: APIContext) => CardDescription | Promise<CardDescription>): APIRoute;
