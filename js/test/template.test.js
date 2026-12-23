import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { RenderError, render, wall } from "hemog";
import { load } from "hemog/node";
import { engine, frame } from "../core.js";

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

test("only a review speaks of the design", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  const says = async (html, options) => (await drawing.render(html, options, true)).warnings;
  const text = (css, words = "Words") => `<p style="${css}">${words}</p>`;
  assert.deepEqual(await says(text("") + text("") + text("line-height: 0.9; width: 90px", "Three words here")), []);
  assert.match((await says(text("line-clamp: 1", "word ".repeat(99))))[0], /“word word .*…” is cut/);
  assert.match((await says(text("position: absolute; right: -40px; top: -20px")))[0], /leaves the card: top, right$/);
  assert.match((await says(text("") + text("position: absolute; top: 4px; left: 4px", "Other")))[0], /“Other” is over “Words”/);
  assert.match((await says(text("color: #222222; background: #333333")))[0], /contrast with what is behind it is 1\.3/);
  assert.match((await says(text("font-size: 20px")))[0], /is 20px/);
  assert.deepEqual(await says("{{#titel}}<p>x</p>{{/titel}}"), ["{{titel}} has no value"]);
  const bad = text("color: #222222; background: #333333; line-clamp: 1", "word ".repeat(99));
  assert.deepEqual((await render(bad)).warnings, []);
  assert.deepEqual((await render(bad)).jpeg, (await drawing.render(bad, {}, true)).jpeg);
});

test("a text that can shrink fits its height and its column, and shrinks before it breaks a word", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  const size = async (html, options) => (await drawing.boxes(html, options)).find(({ mark }) => mark === "t");
  const long = { title: "Everything we got wrong about crossing the country in a fifty-year-old car, and the towns that put us right" };
  const shrinks = "font-size: 100px; line-height: 1; --min-font-size: 30px";
  const alone = await size(`<h1 data-at="t" style="${shrinks}; width: 500px; height: 300px">{{title}}</h1>`, long);
  assert.ok(alone.size < 60 && alone.size >= 30 && alone.height === 300, JSON.stringify(alone));
  // in a column as tall as the card, it leaves room for the others, with no height of its own
  const column = (css) => `<style>body { display: flex; flex-direction: column; padding: 60px } h1 { width: 560px; ${css} }</style><p>Above</p><h1 data-at="t">{{title}}</h1><p data-at="b">Below</p>`;
  const [text, below] = await drawing.boxes(column(shrinks), long);
  assert.ok(text.size < 100 && below.y + below.height <= 570, JSON.stringify([text, below]));
  // it is as large as it can be: two pixels more and it would be cut
  const larger = shrinks.replace("100px", `${text.size + 2}px`).replace("30px", `${text.size + 2}px`);
  assert.deepEqual((await drawing.render(column(shrinks), long, true)).warnings, []);
  assert.match((await drawing.render(column(larger), long, true)).warnings.join(), /is cut/);
  assert.equal((await size(column(shrinks), { title: "Short" })).size, 100);
  // too long even at its smallest, it is cut where it ends
  const much = await drawing.boxes(column(shrinks), { title: "word ".repeat(400) });
  assert.ok(much[0].size === 30 && much[1].y + much[1].height <= 571, JSON.stringify(much));
  // the title may be deeper, in a row, or in a box placed by its bottom
  for (const css of ["", "display: flex; align-items: center", "position: relative"]) {
    const deep = await drawing.boxes(`<body style="${css}"><div style="${css.includes("relative") ? "position: absolute; bottom: 40px; left: 40px; " : ""}width: 600px; ${css ? "" : "height: 600px; display: flex; flex-direction: column"}" data-at="a"><div><p>Above</p><h1 data-at="t" style="${shrinks}">{{title}} {{title}}</h1></div><p data-at="b">Below</p></div></body>`, long);
    const [box, title, last] = deep;
    assert.ok(title.size < 100 && box.y >= 0 && last.y + last.height <= 630, `${css}: ${JSON.stringify(deep)}`);
    if (!css) assert.ok(Math.abs(last.y - title.y - title.height) < 1, `a gap under the title: ${JSON.stringify(deep)}`);
  }
  // boxes in boxes that can't get any smaller take no longer
  const start = performance.now();
  await drawing.boxes(`${"<div>".repeat(40)}<h1 style="${shrinks}">{{title}}</h1><div style="height: 900px"></div>${"</div>".repeat(40)}`, long);
  assert.ok(performance.now() - start < 2000);
  // one long word, beside a photo that it would push away
  const word = '<style>body { display: flex } .a { flex: 1 } .b { width: 500px; height: 630px; background: #ffffff }</style><div class="a"><h1 data-at="t" style="font-size: 120px; --min-font-size: 40px">Donaudampfschifffahrt</h1></div><div class="b" data-at="b"></div>';
  const [one, photo] = await drawing.boxes(word);
  assert.ok(one.size < 80 && one.height < 100 && photo.x === 700 && photo.width === 500, JSON.stringify([one, photo]));
  // without the smallest size, nothing changes
  assert.equal((await size('<h1 data-at="t" style="font-size: 100px; height: 90px; width: 300px">Two words</h1>')).size, 100);
});

test("a title without spaces goes to more lines before it shrinks", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  // a font of squares for U+4E00 to U+4E1F, each as wide as it is tall
  const font = readFileSync(new URL("squares.ttf", import.meta.url));
  const title = Array.from({ length: 24 }, (_, i) => String.fromCodePoint(0x4e00 + i)).join("");
  const [text] = await drawing.boxes('<h1 data-at="t" style="width: 800px; font-size: 100px; line-height: 1; line-clamp: 3; --min-font-size: 40px">{{title}}</h1>', { title, brand: { font } });
  assert.deepEqual([text.size, text.height], [100, 300]);
});

test("fonts come in three formats and with every weight, and their letters keep their distances", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  // bars.ttf has an A from 500 units wide at 100 to 900 at 900, a V of 500, and brings the V 100 closer to an A
  const [ttf, woff, woff2] = ["ttf", "woff", "woff2"].map((end) => readFileSync(new URL(`bars.${end}`, import.meta.url)));
  const wide = async (html, font = ttf) => (await drawing.boxes(`<style>p, h1 { position: absolute; font-size: 100px }</style>${html}`, { brand: { font } }))[0].width;
  assert.equal(await wide('<p data-at="a">AAAA</p>'), 260);
  assert.equal(await wide('<h1 data-at="a">AAAA</h1>'), 320);
  assert.equal(await wide('<h1 data-at="a">AVVA</h1>'), 80 + 40 + 50 + 80);
  assert.equal(await wide('<p data-at="a" style="letter-spacing: -0.1em">AAAA</p>'), 220);
  assert.equal(await wide('<p data-at="a" style="letter-spacing: 7px">AAAA</p>'), 288);
  const card = '<style>p, h1 { font-size: 90px }</style><p>AV ÁA</p><h1>AV ÁA</h1>';
  const drawn = await Promise.all([ttf, woff, woff2].map((font) => drawing.render(card, { brand: { font } })));
  assert.deepEqual(drawn[1].jpeg, drawn[0].jpeg);
  assert.deepEqual(drawn[2].jpeg, drawn[0].jpeg);
  for (const font of [woff, woff2]) await assert.rejects(drawing.render(card, { brand: { font: font.subarray(0, font.length - 40) } }), /unreadable font/);
  await assert.rejects(drawing.render(card, { brand: { font: new TextEncoder().encode("OTTO, with more after it") } }), /PostScript outlines/);
});

test("words of a line can look different, and it still wraps as one", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  const font = readFileSync(new URL("bars.ttf", import.meta.url));
  const box = async (inside, css = "position: absolute") => (await drawing.boxes(`<style>p { font-size: 100px; line-height: 1; ${css} }</style><p data-at="a">${inside}</p>`, { brand: { font } }))[0];
  // 65 wide when regular, 80 when bold; the spaces are those of HTML
  assert.equal((await box("AA <b>AA</b> A")).width, 65 * 3 + 80 * 2 + 25 * 2);
  assert.equal((await box("AA<span> A </span> A")).width, 65 * 4 + 25 * 2);
  assert.equal((await box(" <span>AA</span>AA ")).width, 260);
  assert.equal((await box("AA <span>AA AA</span> AA", "width: 300px")).height, 200);
  assert.equal((await box("<span> </span>")).height, 0);
  // a color goes on in the next line, and the letters are those of the plain text
  const draw = (html) => drawing.render(`<style>p { width: 500px; font-size: 100px; line-height: 1; color: #ffffff } .same { color: #ffffff } .red { color: #ff0000 }</style>${html}`, {});
  assert.deepEqual((await draw('<p>One <span class="same">two three</span> four</p>')).jpeg, (await draw("<p>One two three four</p>")).jpeg);
  assert.notDeepEqual((await draw('<p>One <span class="red">two three</span> four</p>')).jpeg, (await draw('<p>One <span class="red">two</span> three four</p>')).jpeg);
  await assert.rejects(draw('<p>One <span style="font-size: 20px">two</span></p>'), /font-size: a <span> is part of a line/);
  await assert.rejects(draw("<p>One <span><div>two</div></span></p>"), /<div> can't go inside a <span>/);
  await assert.rejects(draw("<p>One <span>two</p>"), /<\/p> closes nothing/);
});

test("a photo keeps the part it is told to", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  // black above, white below: what is left is one or the other
  const { jpeg: photo } = await drawing.render('<style>div { height: 315px; background: black } .b { background: white }</style><div></div><div class="b"></div>');
  const plain = async (color) => (await drawing.render(`<div style="width: 1200px; height: 100px; background: ${color}"></div>`)).jpeg;
  const keep = async (at) => (await drawing.render('<img src="{{cover}}" style="width: 1200px; height: 100px; object-position: {{at}}">', { items: [{ photo }], data: at ? { at } : {} })).jpeg;
  assert.deepEqual(await keep("top"), await plain("black"));
  assert.deepEqual(await keep("50% 100%"), await plain("white"));
  // a name that nothing fills is the middle, which has both
  for (const color of ["black", "white"]) assert.notDeepEqual(await keep(), await plain(color));
  assert.deepEqual(await keep(), await keep("center"));
  await assert.rejects(keep("10px 5px"), /object-position: 10px should be a percentage/);
});

test("borders, shadows and transforms", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  const box = "position: absolute; left: 400px; top: 200px; width: 400px; height: 200px";
  // a border takes room, also from what is placed freely
  const [frame, inside, free] = await drawing.boxes(`<div data-at="a" style="${box}; border: 10px solid #ffffff; padding: 5px"><p data-at="b">x</p><div data-at="c" style="position: absolute; top: 0; right: 0; width: 20px; height: 20px"></div></div>`);
  assert.deepEqual([frame.width, inside.x, inside.y, inside.width, free.x, free.y], [400, 415, 215, 370, 770, 210]);
  assert.equal(frame.corners, undefined);
  // a quarter turn, clockwise around the middle, with what is inside
  const [turned, child] = await drawing.boxes(`<div data-at="a" style="${box}; transform: rotate(90deg)"><div data-at="b" style="width: 100px; height: 100px"></div></div>`);
  assert.deepEqual([turned.x, turned.corners], [400, [{ x: 700, y: 100 }, { x: 700, y: 500 }, { x: 500, y: 500 }, { x: 500, y: 100 }]]);
  assert.deepEqual(child.corners[0], { x: 700, y: 100 });
  // these are what Chrome's getBoundingClientRect says of the same boxes
  const [leans] = await drawing.boxes(`<div data-at="a" style="${box}; transform: perspective(600px) rotateY(40deg)"></div>`);
  assert.deepEqual(leans.corners.map(({ x, y }) => [x, y]), [[405, 173], [726, 218], [726, 382], [405, 427]]);
  const works = (css, tag = "div") => drawing.render(`<${tag} style="${tag === "div" ? box : ""}; ${css}"></${tag}>`);
  for (const css of ["--pattern: none", "--pattern: checks 40px white", "--pattern: lines 4px 40px var(--accent); transform: rotate(9deg)", "border: none", "box-shadow: none", "transform: none", "transform: rotate(0)", "box-shadow: 4px 4px var(--accent)", "border: 300px solid white", "box-shadow: 0 0 200px 50px black", "box-shadow: 0 0 9px -500px black", "transform: rotate(180deg)", "left: -900px; transform: rotate(30deg); box-shadow: 0 0 80px black; border: 4px solid white; background: linear-gradient(red, white)".replace("red", "black")]) await works(css);
  const fails = [
    ["--pattern: stars 9px white", /write dots, grid/], ["--pattern: checks 9px 2px white", /write dots, grid/], ["--pattern: dots 2px white", /from 4 to/], ["--pattern: dots 20px", /write dots, grid/],
    ["border: 2px dashed white", /^border: 2px dashed white: write it as 6px solid/], ["border-top: 2px solid white", /border-top: write border:/],
    ["box-shadow: 0 0 9px white, 0 0 9px black", /write one shadow/], ["box-shadow: inset 0 0 9px white", /box-shadow: inset should be in px/], ["box-shadow: 0 0 900px white", /at most 200px soft/],
    ["transform: scale(2)", /transform: scale\(2\): a card has perspective/], ["transform: rotate(1rad)", /should be in degrees/], ["transform: rotateY(90deg)", /edge-on/], ["transform: perspective(100px) rotateY(80deg)", /too close to the eye/],
  ];
  for (const [css, message] of fails) await assert.rejects(works(css), { message }, css);
  await assert.rejects(works("transform: rotate(4deg)", "body"), /the body can't be turned/);
  await assert.rejects(works("border: 4px solid white", "hemog-wall"), /hemog-wall takes no transform/);
  await assert.rejects(drawing.render('<div style="box-shadow: 0 0 9px black"></div>'.repeat(17)), /at most 16 elements/);
});

test("a review looks at the logo, and at images that were pushed away", async () => {
  const drawing = engine(() => WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url))));
  const logo = (inner) => ({ brand: { logo: new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="64">${inner}</svg>`) } });
  const says = async (html, options) => (await drawing.render(html, options, true)).warnings;
  assert.match((await says("<p>x</p>", logo('<path stroke-dasharray="4 4" d="M0 0h9"/><mask/>')))[0], /the logo has <mask>, stroke-dasharray, which isn't drawn/);
  assert.deepEqual(await says("<p>x</p>", logo('<path stroke-dasharray="none" d="M0 0h9"/>')), []);
  const photo = (await wall("A", [])).jpeg;
  const pushed = (css) => `<style>body { display: flex } p { width: 900px } img { width: 600px; height: 630px; ${css} }</style><p>x</p><img src="{{cover}}">`;
  assert.deepEqual(await says(pushed(""), { items: [{ photo }] }), ["an image leaves the card: right"]);
  assert.deepEqual(await says(pushed("position: absolute; left: 900px"), { items: [{ photo }] }), []);
});

test("what the engine understands is what the guides say", () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
  const apply = read("../../engine/css.blood").match(/priv fn apply[^]*?\n}\n/)[0];
  const names = new Set([...apply.matchAll(/^ {8}("[^=]*?")(?: if .*?)? =>/gm)].filter(({ 0: line, index }) => !apply.slice(index + line.length).startsWith(" fail")).flatMap(([, all]) => all.match(/[\w-]{3,}/g)));
  assert.ok(names.size > 25);
  const said = { guide: read("../preview/index.html"), editor: read("../editor/model.ts"), README: read("../../README.md") };
  for (const name of names) for (const [where, text] of Object.entries(said)) assert.match(text, new RegExp(`(?<![\\w-])${name}(?![\\w-])`), `${name} isn't in the ${where}`);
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
  assert.deepEqual(names.sort(), ["article.html", "cover.html", "poster.html", "review.html", "showcase.html", "wall.html", "words.html"]);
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
  await assert.rejects(render("<style>h1 { filter: blur(4px) }</style><h1>x</h1>"), (error) => {
    assert.ok(error instanceof RenderError);
    assert.match(error.message, /filter/);
    return true;
  });
  for (const bad of ["", undefined, 42, new Uint8Array(1)]) await assert.rejects(render(bad), TypeError);
});
