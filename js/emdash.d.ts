import type { PluginDescriptor, ResolvedPlugin } from "emdash";

export interface HemogOptions {
  /** Where the photos of the site's own card come from. `["posts"]` by default. */
  collections?: string[];
  /** `landscape` draws 16:9 boxes, for videos. */
  shape?: "portrait" | "landscape";
  /** What makes the cards yours. Colors are `#rrggbb`; files are paths from the project's root. */
  brand?: {
    background?: string;
    text?: string;
    accent?: string;
    /** A static TrueType font, ideally bold. */
    font?: string | URL;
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
