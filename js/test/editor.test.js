import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { RenderError } from "hemog";
import { engine } from "../core.js";
import { PIECES, add, describe, linesOf, locate, marked, parse, remove, set, unset, valueOf } from "../preview/model.js";

const wasm = WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url)));
const { boxes, render } = engine(() => wasm);
const folder = new URL("../templates/", import.meta.url);
const shipped = readdirSync(folder).map((name) => readFileSync(new URL(name, folder), "utf8"));
const photo = (await render("<style>body { background: #cc3333 }</style>")).jpeg;
const content = {
  title: "Hello",
  items: Array.from({ length: 3 }, () => ({ photo, title: "One" })),
  brand: { logo: photo },
  data: { site: "Site", author: "Ada", avatar: photo, date: "Today", category: "News", excerpt: "Some words" },
};
const node = (model, label) => model.nodes.find((node) => describe(node).label === label);

test("the engine says where it drew each element, and the marks change nothing", async () => {
  for (const text of shipped) {
    const model = parse(text);
    const found = await boxes(marked(model), content);
    // all but what only shows when there is no category
    const drawn = [...model.nodes.keys()].filter((i) => i > 0 && !/\{\{\^category\}\}\{\{#site\}\}$/.test(text.slice(0, model.nodes[i].at)));
    assert.deepEqual([...new Set(found.map(({ mark }) => +mark))], drawn);
    assert.deepEqual((await render(marked(model), content)).jpeg, (await render(text, content)).jpeg);
  }
});

test("any property of any element can be set and reads back", async () => {
  const values = { "font-size": "41px", color: "#123456", background: "#654321", width: "123px", left: "17px", padding: "9px", "text-align": "center" };
  for (const text of shipped) {
    for (const i of parse(text).nodes.keys()) {
      for (const [name, value] of Object.entries(values)) {
        const before = parse(text);
        const after = parse(set(before, before.nodes[i], name, value));
        assert.equal(valueOf(after, after.nodes[i], name), value, `${name} on ${before.nodes[i].tag}`);
        // nobody else is touched, but those inside, who may inherit it
        for (const [j, other] of before.nodes.entries()) {
          let inside = false;
          for (let up = other; up; up = up.parent) inside ||= up === before.nodes[i];
          if (!inside) assert.equal(valueOf(after, after.nodes[j], name), valueOf(before, other, name));
        }
      }
      const all = Object.entries(values).reduce((text, [name, value]) => {
        const model = parse(text);
        return set(model, model.nodes[i], name, value);
      }, text);
      await boxes(all, content);
    }
  }
});

test("a change goes where the value is written, and keeps the rest as it was", () => {
  const text = "<style>\n  /* h1 { font-size: 1px } */\n  h1 { font-size: 72px; /* big */ color: white }\n  p, h1 { margin: 4px }\n</style>\n<h1>{{title}}</h1>\n<p style='gap: 1px'>x</p>";
  const model = parse(text);
  const [, h1, p] = model.nodes;
  assert.equal(set(model, h1, "font-size", "90px"), text.replace("72px", "90px"));
  assert.equal(set(model, h1, "line-height", "1"), text.replace("white }", "white; line-height: 1 }"));
  // shared with the paragraph: the heading gets its own
  assert.equal(set(model, h1, "margin", "8px"), text.replace("<h1>", '<h1 style="margin: 8px">'));
  assert.equal(set(model, p, "gap", "2px"), text.replace("gap: 1px", "gap: 2px"));
  assert.equal(unset(model, h1, "color"), text.replace("color: white ", ""));
  assert.equal(unset(model, h1, "margin"), text);
  assert.equal(set(parse("<h1>x</h1>"), parse("<h1>x</h1>").nodes[0], "background", "#000"), "<style>\n  body { background: #000 }\n</style>\n<h1>x</h1>");
});

test("inset counts as its sides", () => {
  const model = parse("<style>.a { position: absolute; inset: 1px 2px }</style><div class='a'></div>");
  assert.equal(valueOf(model, model.nodes[1], "left"), "2px");
  const moved = parse(set(model, model.nodes[1], "left", "9px"));
  assert.equal(valueOf(moved, moved.nodes[1], "left"), "9px");
  assert.equal(valueOf(moved, moved.nodes[1], "right"), "2px");
});

test("every piece can be added anywhere, and removing it gives the text back", async () => {
  for (const text of [...shipped, "<h1>{{title}}</h1>\n", "<style>\n</style>\n<body>\n<div>\n</div>\n</body>\n"]) {
    for (const kind of Object.keys(PIECES)) {
      const count = parse(text).nodes.length;
      if (kind === "wall" && text.includes("hemog-wall")) continue;
      for (const i of parse(text).nodes.keys()) {
        const model = parse(text);
        const more = parse(add(model, kind, model.nodes[i]));
        assert.equal(more.nodes.length, count + 1, kind);
        // placing it finds every mistake that drawing it would
        await boxes(more.text, content);
        const before = new Set(model.nodes.map(({ classes, tag }) => tag + classes));
        const added = more.nodes.find(({ classes, tag }) => !before.has(tag + classes));
        const back = parse(remove(more, added));
        assert.equal(back.nodes.length, count);
        assert.deepEqual(back.rules.map(({ body }) => body.length), model.rules.map(({ body }) => body.length));
      }
    }
  }
});

test("removing an element takes its section and its own CSS along", () => {
  const model = parse("<style>\n  .by { gap: 1px }\n  .by img, .by p { margin: 1px }\n  .face { width: 9px }\n</style>\n<div class=\"by\">\n  {{#avatar}}<img class=\"face\" src=\"{{avatar}}\">{{/avatar}}\n  <p>x</p>\n</div>\n");
  assert.equal(remove(model, node(model, "Author's photo")), "<style>\n  .by { gap: 1px }\n  .by img, .by p { margin: 1px }\n</style>\n<div class=\"by\">\n  <p>x</p>\n</div>\n");
  assert.equal(remove(model, node(model, "By")), "<style>\n</style>\n");
});

test("an element leads to its lines", () => {
  const model = parse("<style>\n  h1 {\n    color: white\n  }\n  p { gap: 0 }\n</style>\n<h1>{{title}}</h1>");
  assert.deepEqual([...linesOf(model, model.nodes[1])].sort(), [2, 3, 4, 7]);
});

test("the engine's errors lead to their place, and to what was meant", async () => {
  const cases = [
    ["<style>h1 { font-sise: 4px }</style><h1>x</h1>", "font-sise", "font-size"],
    ["<style>h1 { color: white } p { color: rde }</style>", "rde"],
    ["<style>h1 { width: 4em }</style>", "4em"],
    ["<style>h1 { display: grid }</style>", "grid"],
    ["<h1>x</h1><dvi>x</dvi>", "dvi", "div"],
    ["<h1>{{#title}}x</h1>", "{{#title}}"],
    ["<div><h1>x</h1>", "<div"],
    ["<h1 style='colour: white'>x</h1>", "colour", "color"],
  ];
  for (const [text, where, meant] of cases) {
    const error = await render(text).catch((error) => error);
    assert.ok(error instanceof RenderError, text);
    const place = locate(parse(text), error.message);
    assert.equal(place && text.slice(place.from, place.to), where, error.message);
    assert.equal(place.meant, meant);
  }
});

test("half-written text is read without failing", () => {
  const text = shipped[0];
  for (let end = 0; end < text.length; end += 7) {
    const model = parse(text.slice(0, end));
    for (const node of model.nodes) for (const name of ["color", "left"]) valueOf(model, node, name);
  }
});
