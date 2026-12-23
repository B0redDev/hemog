import type { PluginDescriptor, ResolvedPlugin } from "emdash";

export interface HemogOptions {
  /** Where the photos of the site's own card come from. `["posts"]` by default. */
  collections?: string[];
  /** `landscape` draws 16:9 boxes, for videos. */
  shape?: "portrait" | "landscape";
  /** A path to the card's HTML and CSS, from the project's root. Without it, the wall is drawn. It sees `{{site}}`, `{{date}}` (YYYY-MM-DD, an entry's), `{{author}}` (the entry's `author`, when it is a plain string) and `{{entry}}` (false on the site's card). */
  template?: string | URL;
  /** What makes the cards yours. Colors are `#rrggbb`; files are paths from the project's root. */
  brand?: {
    background?: string;
    text?: string;
    accent?: string;
    /** A .ttf, .woff or .woff2: a bold one, or a variable one, which is drawn at each weight. */
    font?: string | URL;
    /** The font of a template's regular text. When only `font` is given, it does for both weights. The wall ignores it. */
    fontRegular?: string | URL;
    /** SVG, PNG, WebP or JPEG, drawn up to 520×64. */
    logo?: string | URL;
    /** An image behind everything, 1200×630. */
    backdrop?: string | URL;
  };
}

/** Gives every page without a social image a card: `emdash({ plugins: [hemog()] })`. */
export function hemog(options?: HemogOptions): PluginDescriptor;

/** What EmDash calls at startup. */
export function createPlugin(options?: object): ResolvedPlugin;
