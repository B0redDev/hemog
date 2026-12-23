import { readFileSync } from "node:fs";

import { load } from "hemog/node";
import { definePlugin } from "emdash";
import { pluginResponse } from "emdash/plugin";

const ID = "hemog";
const VERSION = "0.8.1"; // the package's, which a test checks
const ROUTE = `/_emdash/api/plugins/${ID}/card`;
const FILES = ["font", "fontRegular", "logo", "backdrop"];

const PHOTOS = 12; // the boxes of the largest wall
const PHOTO_BYTES = 8 << 20;
const KEEP = 20; // cards

/**
 * The plugin for `emdash({ plugins: [hemog()] })`. This runs in Node, while Astro reads its configuration, and options
 * travel to the site as JSON: so the brand's files are read here and sent along.
 */
export function hemog({ collections = ["posts"], shape, brand = {}, template } = {}) {
  // the brand saved with the template, then what is given here
  const design = template && load(template);
  const own = Object.entries(brand).map(([key, value]) => [key, FILES.includes(key) && value ? readFileSync(value) : value]);
  const inlined = Object.entries({ ...design?.brand, ...Object.fromEntries(own) }).map(([key, value]) => [
    key,
    FILES.includes(key) && value ? value.toString("base64") : value,
  ]);
  return {
    id: ID,
    version: VERSION,
    format: "native",
    entrypoint: "hemog/emdash",
    options: { collections, shape, brand: Object.fromEntries(inlined), template: design?.template },
  };
}

/** The first image of an entry that is in the site's own media library. */
function photoOf({ data }) {
  for (const value of Object.values(data)) {
    if (value?.id && value.mimeType?.startsWith("image/") && (value.provider ?? "local") === "local") return value.id;
  }
}

const titleOf = ({ data }) => String(data.title ?? data.name ?? "");

async function latest(ctx, collections, locale) {
  const where = { status: "published", ...(locale && { locale }) };
  const orderBy = { publishedAt: "desc" };
  // half of them may have no photo
  const lists = await Promise.all(
    collections.map((name) => ctx.content.list(name, { where, orderBy, limit: PHOTOS * 2 }).catch(() => ({ items: [] }))),
  );
  return lists
    .flatMap(({ items }) => items)
    .filter(photoOf)
    .sort((a, b) => String(b.publishedAt).localeCompare(String(a.publishedAt)));
}

export function createPlugin({ collections = ["posts"], shape, brand = {}, template } = {}) {
  let look; // the brand with its files decoded
  const cards = new Map(); // recent cards by what they show, so that a crowd asking for one draws it once

  async function draw(ctx, title, entries, entry) {
    const { render, wall } = await import("hemog");
    look ??= Object.fromEntries(
      Object.entries(brand).map(([key, value]) => [key, FILES.includes(key) && value ? Buffer.from(value, "base64") : value]),
    );
    const items = await Promise.all(
      entries.map(async (item) => ({
        photo: await ctx.media.readBytes(photoOf(item), { maxBytes: PHOTO_BYTES }).then(
          ({ bytes }) => bytes,
          () => null,
        ),
        // on an entry's wall the photos set the scene: their titles would compete with its own
        title: entry && !template ? "" : titleOf(item),
      })),
    );
    const warn = (card) => {
      for (const warning of card.warnings) ctx.log?.warn(`${title}: ${warning}`);
      return card;
    };
    if (!template) return warn(await wall(title, items, { shape, brand: look }));
    const date = entry?.publishedAt && String(entry.publishedAt).slice(0, 10);
    const author = entry?.data.author;
    const data = { site: ctx.site.name, entry: !!entry, ...(date && { date }), ...(typeof author === "string" && { author }) };
    return warn(await render(template, { title, items, brand: look, data }));
  }

  /** The card of an entry, or of the site. */
  async function card(ctx, entry, locale) {
    let others = entry ? (await latest(ctx, [entry.type], locale)).filter(({ id }) => id !== entry.id) : [];
    if (!others.length) others = await latest(ctx, collections, locale);
    const entries = [...(entry && photoOf(entry) ? [entry] : []), ...others].slice(0, PHOTOS);
    const title = (entry && titleOf(entry)) || ctx.site.name;
    // a template shows more of an entry than its title, such as its date: its card is its own
    const own = template && entry && [entry.id, entry.updatedAt];
    const key = JSON.stringify([title, !entry, own, entries.map(({ id, updatedAt }) => [id, updatedAt])]);
    let drawing = cards.get(key);
    if (!drawing) {
      drawing = draw(ctx, title, entries, entry);
      cards.set(key, drawing);
      if (cards.size > KEEP) cards.delete(cards.keys().next().value);
      // a photo that couldn't be read may be back soon
      drawing.then(({ complete }) => complete || cards.delete(key), () => cards.delete(key));
    }
    return drawing;
  }

  return definePlugin({
    id: ID,
    version: VERSION,
    capabilities: ["content:read", "media:bytes:read"],
    hooks: {
      "page:metadata": ({ page }, ctx) => {
        if (page.image || page.seo?.ogImage) return null; // the editor or the theme chose one
        const params = page.content
          ? { collection: page.content.collection, id: page.content.id, v: page.articleMeta?.modifiedTime }
          : // social networks remember an image by its URL: a new one each day shows them the new entries
            { locale: page.locale, v: new Date().toISOString().slice(0, 10) };
        const query = new URLSearchParams(Object.entries(params).filter(([, value]) => value));
        const url = new URL(`${ROUTE}?${query}`, page.siteUrl || ctx.site.url || page.url).href;
        return [
          { kind: "property", property: "og:image", content: url },
          { kind: "property", property: "og:image:type", content: "image/jpeg" },
          { kind: "property", property: "og:image:width", content: "1200" },
          { kind: "property", property: "og:image:height", content: "630" },
          { kind: "meta", name: "twitter:card", content: "summary_large_image" },
          { kind: "meta", name: "twitter:image", content: url },
        ];
      },
    },
    routes: {
      card: {
        public: true,
        methods: ["GET", "HEAD"],
        request: { body: "none" },
        response: "raw",
        // the same for every card, also one without a photo that may be back soon: those already drawn are kept here
        cacheControl: "public, max-age=600, stale-while-revalidate=600",
        // the query only points at an entry: what a card says comes from the database, never from the URL
        handler: async (ctx) => {
          const query = new URL(ctx.request.url).searchParams;
          const [collection, id] = [query.get("collection"), query.get("id")];
          let entry;
          if (collection || id) {
            entry = await ctx.content.get(collection ?? "", id ?? "").catch(() => null);
            if (entry?.status !== "published") return pluginResponse({ status: 404 });
          }
          const { jpeg } = await card(ctx, entry, entry ? entry.locale : query.get("locale"));
          return pluginResponse({ headers: { "content-type": "image/jpeg" }, body: { kind: "bytes", value: jpeg } });
        },
      },
    },
  });
}
