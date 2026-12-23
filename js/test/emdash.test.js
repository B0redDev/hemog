import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { wall } from "hemog";
import { createPlugin, hemog } from "hemog/emdash";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url)));
const photos = {};
for (const [id, background] of Object.entries({ blue: "#3366cc", red: "#cc3333" })) {
  photos[id] = (await wall(id, [], { brand: { background } })).jpeg;
}

const image = (id) => ({ id, provider: "local", mimeType: "image/jpeg" });
const entry = (id, data, more) => ({
  id,
  type: "posts",
  status: "published",
  locale: "en",
  publishedAt: `2026-01-0${id}`,
  updatedAt: "1",
  data,
  ...more,
});

/** A plugin on a site with these entries; `read` lists the photos it asked for. */
function site(entries, options) {
  const read = [];
  const plugin = createPlugin(options);
  const matches = (collection, where) => (item) =>
    item.type === collection && item.status === where.status && (!where.locale || item.locale === where.locale);
  const ctx = {
    site: { name: "My Blog", url: "https://example.com" },
    content: {
      get: async (collection, id) => entries.find((item) => item.type === collection && item.id === id) ?? null,
      list: async (collection, { where }) => ({ items: entries.filter(matches(collection, where)) }),
    },
    media: {
      readBytes: async (id) => {
        read.push(id);
        if (!photos[id]) throw new Error("not found");
        return { bytes: photos[id] };
      },
    },
  };
  return {
    read,
    tags: (page) => plugin.hooks["page:metadata"].handler({ page: { url: "http://localhost/", ...page } }, ctx),
    card: async (query) => {
      const request = new Request(`https://example.com/card?${new URLSearchParams(query)}`);
      const { status = 200, body } = await plugin.routes.card.handler({ ...ctx, request });
      return { status, jpeg: body?.value };
    },
  };
}

test("the versions agree, and the brand's files travel with the options", () => {
  const { version: declared, options } = hemog({ brand: { accent: "#00ff00", logo: new URL("../package.json", import.meta.url) } });
  assert.equal(declared, version);
  assert.equal(createPlugin().version, version);
  assert.equal(options.brand.accent, "#00ff00");
  assert.equal(JSON.parse(Buffer.from(options.brand.logo, "base64")).version, version);
});

test("only pages without an image get a card", () => {
  const { tags } = site([]);
  assert.equal(tags({ image: "https://example.com/a.jpg" }), null);
  assert.equal(tags({ seo: { ogImage: "https://example.com/a.jpg" } }), null);
  const url = tags({ content: { collection: "pages", id: "7" } }).find(({ property }) => property === "og:image").content;
  assert.equal(url, "https://example.com/_emdash/api/plugins/hemog/card?collection=pages&id=7");
});

test("an entry's card has its title, its photo first and no titles on the photos", async () => {
  const own = entry("1", { title: "Mine", cover: image("red") });
  const { card } = site([entry("2", { title: "Other", cover: image("blue") }), own]);
  const { jpeg } = await card({ collection: "posts", id: "1" });
  assert.deepEqual(jpeg, (await wall("Mine", [{ photo: photos.red }, { photo: photos.blue }])).jpeg);
});

test("the site's card has its name and the latest entries, whatever the URL says", async () => {
  const { card } = site([
    entry("1", { title: "Old", cover: image("red") }),
    entry("2", { title: "New", cover: image("blue") }),
    entry("3", { title: "No photo" }),
    entry("4", { title: "Draft", cover: image("red") }, { status: "draft" }),
    entry("5", { title: "A file", attachment: { id: "red", mimeType: "application/pdf" } }),
  ]);
  const expected = await wall("My Blog", [{ photo: photos.blue, title: "New" }, { photo: photos.red, title: "Old" }]);
  assert.deepEqual((await card({ title: "Hacked" })).jpeg, expected.jpeg);
});

test("an entry that isn't published has no card", async () => {
  const { card } = site([entry("1", { title: "Secret" }, { status: "draft" })]);
  for (const query of [{ collection: "posts", id: "1" }, { collection: "posts", id: "9" }, { id: "1" }, { collection: "x" }]) {
    assert.equal((await card(query)).status, 404);
  }
});

test("a crowd draws a card once, and junk in the URL doesn't draw another", async () => {
  const { card, read } = site([entry("1", { title: "Post", cover: image("blue") })]);
  await Promise.all(["1", "2", "3"].map((v) => card({ v })));
  await card({ locale: "en" });
  assert.deepEqual(read, ["blue"]);
});

test("a card with an unreadable photo is drawn, but not kept", async () => {
  const { card, read } = site([entry("1", { title: "Post", cover: image("gone") })]);
  assert.ok((await card({})).jpeg.length);
  await card({});
  assert.deepEqual(read, ["gone", "gone"]);
});
