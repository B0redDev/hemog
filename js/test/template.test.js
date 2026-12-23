import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { RenderError, render, wall } from "hemog";
import { load } from "hemog/node";
import { frame } from "../core.js";

const native = fileURLToPath(new URL("../../python/hemog/bin/hemog", import.meta.url));

const template = `<style>
  body { display: flex; align-items: center; gap: 24px; padding: 40px; background: #123456 }
  h1 { font-size: 64px; color: white }
  img { width: 200px; height: 200px }
</style>
<img src="{{avatar}}"><h1>{{title}}</h1>`;
const isJpeg = (data) => data[0] === 0xff && data[1] === 0xd8 && data.at(-2) === 0xff && data.at(-1) === 0xd9;

test("a template draws a card, and an image in its data reaches it", async () => {
  const avatar = (await wall("A", [], { brand: { background: "#cc3333" } })).jpeg;
  const plain = await render(template, { title: "Hello" });
  const withImage = await render(template, { title: "Hello", data: { avatar } });
  assert.ok(plain.complete && withImage.complete && isJpeg(plain.jpeg) && isJpeg(withImage.jpeg));
  assert.notDeepEqual(withImage.jpeg, plain.jpeg);
  // an ArrayBuffer is an image too
  assert.deepEqual((await render(template, { title: "Hello", data: { avatar: avatar.buffer.slice(avatar.byteOffset, avatar.byteOffset + avatar.length) } })).jpeg, withImage.jpeg);
});

test("a template draws the same bytes as the native engine", { skip: !existsSync(native) }, async () => {
  const avatar = (await wall("A", [], { brand: { background: "#cc3333" } })).jpeg;
  const items = [{ photo: avatar, title: "One", topic: "Topic" }];
  const options = { title: "Perché l'eredità conta, in a title that wraps", data: { avatar }, items };
  const text = `${template}{{#items}}<p>{{topic}}</p>{{/items}}`;
  const { stdout, status } = spawnSync(native, { input: frame(options.title, items, { ...options, template: text }) });
  assert.equal(status, 0);
  assert.ok(stdout.equals((await render(text, options)).jpeg));
});

test("a card says what it could not show, and what would be ignored is refused", async () => {
  const { complete, warnings } = await render("<h1>{{title}}</h1><p>{{titel}}</p>", { title: "日本 ok" });
  assert.ok(complete);
  assert.deepEqual(warnings, ["{{titel}} has no value", "no font has 日本: a brand font that has them would draw them"]);
  assert.deepEqual((await wall("Perché no? 日", [])).warnings, ["no font has 日: a brand font that has them would draw them"]);
  await assert.rejects(render("card.html"), /is it a path/);
  await assert.rejects(render("<p></p>", { accent: "#ffffff" }), /unknown option: accent, which goes in brand/);
  await assert.rejects(wall("A", [], { brand: { logo: "logo.svg" } }), /brand.logo should be the bytes/);
  await assert.rejects(wall("A", [], { brand: { acent: "#ffffff" } }), /unknown option: brand.acent/);
  await assert.rejects(wall("A", [{ photo: "a.jpg" }]), /the photo of item 0 should be the bytes/);
});

test("a design is loaded with the brand saved beside it", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "hemog-"));
  t.after(() => rmSync(folder, { recursive: true }));
  writeFileSync(join(folder, "my card.html"), "<h1>{{title}}</h1>");
  assert.deepEqual(load(join(folder, "my card.html")), { template: "<h1>{{title}}</h1>", brand: {} });
  writeFileSync(join(folder, "my card.json"), '{"brand": {"accent": "#00ff00", "logo": "my card.logo.svg", "font": ""}}');
  writeFileSync(join(folder, "my card.logo.svg"), "<svg/>");
  assert.deepEqual(load(join(folder, "my card.html")).brand, { accent: "#00ff00", logo: Buffer.from("<svg/>"), font: "" });
});

test("an item shows any other field that it has, and an image among them", async () => {
  const photo = (await wall("A", [], { brand: { background: "#cc3333" } })).jpeg;
  const text = "<p>{{by}}</p>{{#items}}<p>{{topic}}: {{title}} {{badge}} {{n}} {{by}}</p>{{/items}}";
  const loop = {};
  loop.self = loop;
  // what the template doesn't name is never read, even when it isn't JSON
  const items = [{ photo, title: "One", badge: 7, topic: "Zelda", n: 0, loop, big: 1n }, { photo, title: "Two", by: "Bob" }];
  const drawn = await render(text, { items, data: { by: "Ada" } });
  const same = await render("<p>Ada</p><p>Zelda: One 7 0 Ada</p><p>: Two   Bob</p>", { items: [{ photo }, { photo }] });
  assert.deepEqual(drawn.jpeg, same.jpeg);
  const face = '{{#items}}<img src="{{face}}" style="width: 100px; height: 100px">{{/items}}';
  const [red, none] = await Promise.all([render(face, { items: [{ photo, face: photo }] }), render(face, { items: [{ photo }] })]);
  assert.notDeepEqual(red.jpeg, none.jpeg);
  // an item can't pass for another photo, and the wall stays as it was
  assert.deepEqual(frame("T", [{ photo, title: "One", topic: "Zelda" }]), frame("T", [{ photo, title: "One" }]));
});

test("a photo that can't be read leaves the card incomplete, one that isn't there doesn't", async () => {
  const image = '<img src="{{cover}}" style="width: 100px; height: 100px">';
  assert.ok((await render(image)).complete);
  assert.ok(!(await render(image, { items: [{ photo: new Uint8Array(9) }] })).complete);
});

test("brand.fontRegular changes a template's regular text, and nothing of the wall", async () => {
  const fontRegular = readFileSync(new URL("../../python/hemog/fonts/Geist-Bold.ttf", import.meta.url));
  const text = "<style>p { font-size: 64px; color: white }</style><p>Regular text</p>";
  assert.notDeepEqual((await render(text, { brand: { fontRegular } })).jpeg, (await render(text)).jpeg);
  assert.deepEqual(frame("A title", [], { brand: { fontRegular } }), frame("A title", []));
});

test("the shipped templates draw with everything and with nothing", async () => {
  const folder = new URL("../templates/", import.meta.url);
  const names = readdirSync(folder).filter((name) => name.endsWith(".html"));
  assert.deepEqual(names.sort(), ["article.html", "cover.html", "poster.html", "wall.html", "words.html"]);
  const photo = (await wall("A", [], { brand: { background: "#cc3333" } })).jpeg;
  const logo = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="64"><rect width="200" height="64" fill="#fff"/></svg>');
  const full = {
    items: Array.from({ length: 12 }, () => ({ photo, title: "Night train to Lisbon", badge: 9.1 })),
    brand: { logo },
    data: { site: "Example site", author: "Ada Lovelace", avatar: photo, date: "2026-03-14", category: "Travel" },
  };
  for (const name of names) {
    const shipped = readFileSync(new URL(name, folder), "utf8");
    for (const title of ["Hello", "A very long title ".repeat(20)]) {
      for (const options of [{ title, ...full }, { title }]) {
        const { jpeg, complete } = await render(shipped, options);
        assert.ok(complete && isJpeg(jpeg), name);
      }
    }
  }
});

test("a template that can't be drawn says what to fix", async () => {
  await assert.rejects(render("<style>h1 { box-shadow: 0 0 4px black }</style><h1>x</h1>"), (error) => {
    assert.ok(error instanceof RenderError);
    assert.match(error.message, /box-shadow/);
    return true;
  });
  for (const bad of ["", undefined, 42, new Uint8Array(1)]) await assert.rejects(render(bad), TypeError);
});
