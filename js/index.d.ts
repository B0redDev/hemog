type Bytes = Uint8Array | ArrayBuffer;

export interface Item<Photo = Bytes> {
  /** The encoded photo. Leave it out when it couldn't be fetched: the card is then incomplete. */
  photo?: Photo | null;
  title?: string;
  /** A few characters in a disc: a score, a rank. */
  badge?: string | number;
  /** Anything else a template shows inside `{{#items}}`, such as `{{topic}}`. Bytes are images. `wall` ignores it. */
  [name: string]: unknown;
}

/** What makes a site's cards its own. Colors are `#rrggbb`. */
export interface Brand {
  background?: string;
  text?: string;
  accent?: string;
  /** A .ttf, .woff or .woff2: a bold one, or a variable one, which is drawn at each weight. */
  font?: Bytes;
  /** The font of a template's regular text. When only `font` is given, it does for both weights. `wall` ignores it. */
  fontRegular?: Bytes;
  /** SVG, PNG, WebP or JPEG, drawn up to 520×64. */
  logo?: Bytes;
  /** An image behind everything, 1200×630. */
  backdrop?: Bytes;
}

export interface Options {
  /** `landscape` draws 16:9 boxes, for videos. */
  shape?: "portrait" | "landscape";
  brand?: Brand;
  /** JPEG quality, 1 to 100. */
  quality?: number;
}

export interface RenderOptions {
  title?: string;
  items?: Iterable<Item>;
  /** What the template shows as `{{name}}`. Bytes at the top level are images: `<img src="{{name}}">`. */
  data?: Record<string, unknown>;
  brand?: Brand;
  /** JPEG quality, 1 to 100. */
  quality?: number;
}

export interface Card {
  jpeg: Uint8Array<ArrayBuffer>;
  /** False when a photo was missing or broken: worth drawing again later. */
  complete: boolean;
  /** What the card could not show, in words: a name without a value, characters that no font has. It is drawn all the same. */
  warnings: string[];
}

/** The engine could not draw a card: unusable input, or a crash. */
export class RenderError extends Error {}

/** A tilted wall of photos, the most important first, with the logo and `title` bottom left. */
export function wall(title: string, items: Iterable<Item>, options?: Options): Promise<Card>;

/** A card drawn from an HTML and CSS `template`: its text, not a path. */
export function render(template: string, options?: RenderOptions): Promise<Card>;
