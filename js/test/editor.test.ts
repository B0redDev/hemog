import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { RenderError } from "hemog";
import { engine } from "../core.js";
import { axesOf, covers, into, pulled, seen } from "../editor/turn.ts";
import { CARD, PIECES, add, canMove, change, describe, duplicate, fit, frameOf, isFree, lift, linesOf, locate, marked, move, nudge, parse, placeAt, remove, resize, roomOf, set, settle, unset, valueOf, within } from "../editor/model.ts";
import { snap, snapEdge } from "../editor/snap.ts";

const wasm = WebAssembly.compile(readFileSync(new URL("../dist/hemog.wasm", import.meta.url)));
const { boxes, render } = engine(() => wasm);
const folder = new URL("../templates/", import.meta.url);
const shipped = readdirSync(folder).map((name) => readFileSync(new URL(name, folder), "utf8"));
const photo = (await render("<style>body { background: #cc3333 }</style>")).jpeg;
const content = {
  title: "Hello",
  items: Array.from({ length: 3 }, () => ({ photo, title: "One" })),
  brand: { logo: photo },
  data: { site: "Site", author: "Ada", avatar: photo, date: "Today", category: "News", excerpt: "Some words", rating: "9" },
};
const node = (model, label) => model.nodes.find((node) => describe(node).label === label);

test("the engine says where it drew each element, and the marks change nothing", async () => {
  for (const text of shipped) {
    const model = parse(text);
    const found = await boxes(marked(model), content);
    // all but what only shows when something is missing, and what is in it
    const missing = (node): boolean => Boolean(node) && (/\{\{\^(category|cover)\}\}(\{\{#\w+\}\})?$/.test(text.slice(0, Math.max(node.at, 0))) || missing(node.parent));
    const drawn = [...model.nodes.keys()].filter((i) => i > 0 && !missing(model.nodes[i]));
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

/** Where the engine draws an element, and the box it is placed in. */
async function drawnAt(model, node) {
  const all = await boxes(marked(model), content);
  const of = (node) => (node.at < 0 || node.tag === "body" ? CARD : all.find(({ mark }) => +mark === model.nodes.indexOf(node)));
  return { box: of(node), frame: node.parent && of(frameOf(model, node)) };
}

test("a free element goes where it is put, and holds on to the nearest sides", async () => {
  const styles = ["left: 10px; top: 20px", "right: 10px; bottom: 20px", "left: 5px; right: 700px; top: 0", "", "inset: 40px 700px 400px 80px", "left: 10px; top: 9px; margin: 7px 11px"];
  const inside = { plain: "", held: "position: absolute; left: 100px; top: 50px; width: 900px; height: 500px; padding: 30px" };
  for (const style of styles) {
    for (const outer of Object.values(inside)) {
      const text = `<style>\n  .in { ${outer} }\n  .a { position: absolute; ${style} }\n  .size { width: 200px; height: 100px }\n</style>\n<div class="in">\n  <div class="a${style.includes("right: 700") || style.includes("inset") ? "" : " size"}"></div>\n</div>\n`;
      for (const [x, y] of [[0, 0], [120, 60], [640, 300], [700, 60], [130, 420]]) {
        const model = parse(text);
        const { box, frame } = await drawnAt(model, model.nodes[2]);
        const moved = parse(placeAt(model, model.nodes[2], { ...box, x: frame.x + x, y: frame.y + y }, frame));
        const after = await drawnAt(moved, moved.nodes[2]);
        assert.deepEqual({ ...after.box, mark: "" }, { ...box, x: frame.x + x, y: frame.y + y, mark: "" }, `${style} | ${outer} | ${x},${y}\n${moved.text}`);
        const both = /inset|right: 700/.test(style);
        // a nudge changes numbers, not sides
        const nudged = parse(nudge(moved, moved.nodes[2], { x: 1, y: -10 }, after.box, frame));
        const now = (await drawnAt(nudged, nudged.nodes[2])).box;
        assert.deepEqual([now.x, now.y], [after.box.x + 1, after.box.y - 10]);
      }
    }
  }
});

/** Where each element that is drawn once is. */
async function drawn(model, options = content) {
  const all = await boxes(marked(model), options);
  const out = new Map([[model.nodes[0], CARD]]);
  for (const [i, node] of model.nodes.entries()) {
    const found = all.filter(({ mark }) => +mark === i);
    if (found.length === 1) out.set(node, found[0]);
  }
  return out;
}

test("an element taken out of the order goes where it is dragged, and nothing else moves", async () => {
  const rows = '<style>.a { display: flex; gap: 12px; padding: 20px; align-items: center; justify-content: space-between } .b { display: flex; justify-content: flex-end } img { width: 90px } p { margin: 3px 5px }</style><div class="a"><p>One</p><img src="{{cover}}"><p>Three</p></div><div class="b"><p>Four</p><h1>Five</h1></div><div><div><p>Alone</p></div></div>';
  let count = 0;
  for (const text of [...shipped, rows]) {
    const model = parse(text);
    const before = await drawn(model);
    for (const [index, node] of model.nodes.entries()) {
      if (!before.has(node) || ["body", "hemog-wall"].includes(node.tag)) continue;
      const at = before.get(node);
      const lifted = parse(lift(model, node, before));
      const still = await drawn(lifted);
      const to = { ...at, x: at.x + 37, y: at.y - 21 };
      const moved = parse(placeAt(lifted, lifted.nodes[index], to, roomOf(lifted, lifted.nodes[index], still)));
      const after = await drawn(moved);
      const { label } = describe(node);
      for (const [i, other] of model.nodes.entries()) {
        if (!before.has(other)) continue;
        const [was, stays, is] = [before.get(other), still.get(lifted.nodes[i]), after.get(moved.nodes[i])];
        const along = within(other, node) ? [37, -21] : [0, 0];
        for (const side of ["x", "y", "width", "height"]) {
          const by = { x: along[0], y: along[1] }[side] ?? 0;
          assert.ok(Math.abs(stays[side] - was[side]) <= 1, `${label} lifted: ${side} of ${describe(other).label} ${was[side]} -> ${stays[side]}\n${lifted.text}`);
          assert.ok(Math.abs(is[side] - was[side] - by) <= 1, `${label} moved: ${side} of ${describe(other).label} ${was[side]} -> ${is[side]}\n${moved.text}`);
        }
      }
      if (isFree(model, node)) continue;
      const back = parse(settle(lifted, lifted.nodes[index], still));
      const again = await drawn(back);
      for (const [i, other] of model.nodes.entries()) if (before.has(other)) assert.ok(["x", "y", "width", "height"].every((side) => Math.abs(again.get(back.nodes[i])[side] - before.get(other)[side]) <= 1), `${label} back: ${describe(other).label}\n${back.text}`);
      count++;
    }
  }
  assert.ok(count > 25);
});

test("a free element can be pulled from any side", async () => {
  const model = parse('<style>.a { position: absolute; right: 100px; bottom: 90px; width: 200px; height: 100px }</style><div class="a"></div>');
  const all = await drawn(model);
  const to = { x: 700, y: 300, width: 333, height: 77 };
  const now = parse(fit(model, model.nodes[1], to, CARD, ["width", "height"]));
  const { x, y, width, height } = (await drawn(now)).get(now.nodes[1]);
  assert.deepEqual({ x, y, width, height }, to);
  assert.equal(all.size, 2);
});

test("a long title put at the bottom stays on the card", async () => {
  const model = parse('<style>h1 { position: absolute; left: 0; top: 0; width: 700px; font-size: 60px; line-clamp: 4 }</style><h1>{{title}}</h1>');
  const { box, frame } = await drawnAt(model, model.nodes[1]);
  const low = placeAt(model, model.nodes[1], { ...box, x: 56, y: 630 - 56 - box.height }, frame);
  const [long] = await boxes(marked(parse(low)), { ...content, title: "A title that goes on for quite a while and then some ".repeat(3) });
  assert.ok(long.height > box.height * 2);
  assert.equal(long.y + long.height, 630 - 56);
});

test("an element takes the size it is given", async () => {
  for (const style of ["position: absolute; left: 10px; top: 20px; width: 50%; height: 80px", "position: absolute; inset: 40px 700px 400px 80px", "width: 90px; height: 90px", "position: absolute; right: 9px; bottom: 9px; width: 5px; height: 5px"]) {
    const model = parse(`<style>.a { ${style} }</style><div class="a"></div>`);
    const { box, frame } = await drawnAt(model, model.nodes[1]);
    const sized = parse(resize(model, model.nodes[1], box, frame, { width: 240, height: 120 }));
    const after = (await drawnAt(sized, sized.nodes[1])).box;
    assert.deepEqual([after.width, after.height], [240, 120], sized.text);
  }
});

test("any element can be moved next to or into any other, and nothing is lost on the way", async () => {
  const letters = (text) => [...text.replace(/\s/g, "")].sort().join("");
  let count = 0;
  for (const text of shipped) {
    const model = parse(text);
    for (const node of model.nodes) {
      for (const target of model.nodes) {
        for (const where of ["before", "after", "inside"]) {
          const { text: moved, index } = move(model, node, target, where);
          if (!canMove(node, target, where)) {
            assert.equal(moved, text);
            continue;
          }
          const after = parse(moved);
          assert.equal(letters(moved), letters(text));
          assert.equal(after.nodes.length, model.nodes.length);
          const landed = after.nodes[index];
          assert.equal(landed.tag + landed.classes + landed.words, node.tag + node.classes + node.words, `${where}\n${moved}`);
          const beside = where === "inside" ? landed.parent : after.nodes.filter(({ parent }) => parent === landed.parent)[after.nodes.filter(({ parent }) => parent === landed.parent).indexOf(landed) + (where === "before" ? 1 : -1)];
          assert.equal(beside.tag + beside.classes + beside.words, target.tag + target.classes + target.words, `${where}\n${moved}`);
          await boxes(moved, content);
          count++;
        }
      }
    }
  }
  assert.ok(count > 300);
});

test("moving keeps the lines tidy, and a section with its element", () => {
  const text = '<div class="a">\n  {{#site}}<p>{{site}}</p>{{/site}}\n  <h1>{{title}}</h1>\n</div>\n<div class="b">\n</div>\n';
  const model = parse(text);
  const [, a, site, h1, b] = model.nodes;
  assert.equal(move(model, site, h1, "after").text, '<div class="a">\n  <h1>{{title}}</h1>\n  {{#site}}<p>{{site}}</p>{{/site}}\n</div>\n<div class="b">\n</div>\n');
  assert.equal(move(model, site, b, "inside").text, '<div class="a">\n  <h1>{{title}}</h1>\n</div>\n<div class="b">\n  {{#site}}<p>{{site}}</p>{{/site}}\n</div>\n');
  assert.equal(move(model, a, b, "inside").text, '<div class="b">\n  <div class="a">\n    {{#site}}<p>{{site}}</p>{{/site}}\n    <h1>{{title}}</h1>\n  </div>\n</div>\n');
  assert.equal(move(model, b, a, "before").text, '<div class="b">\n</div>\n<div class="a">\n  {{#site}}<p>{{site}}</p>{{/site}}\n  <h1>{{title}}</h1>\n</div>\n');
  const twice = duplicate(model, site);
  assert.equal(twice.text, text.replace("  <h1>", "  {{#site}}<p>{{site}}</p>{{/site}}\n  <h1>"));
  assert.equal(parse(twice.text).nodes[twice.index].words, "{{site}}");
  assert.equal(twice.index, 3);
});

test("a box is pulled to what is near it, or to the grid", () => {
  const box = { x: 0, y: 0, width: 200, height: 100 };
  const other = { x: 300, y: 200, width: 90, height: 50 };
  assert.deepEqual(snap({ ...box, x: 53, y: 267 }, [], 8), { box: { ...box, x: 56, y: 265 }, guides: { x: 56, y: 315 } });
  assert.deepEqual(snap({ ...box, x: 948, y: 101 }, [other], 8), { box: { ...box, x: 944, y: 100 }, guides: { x: 1144, y: 200 } });
  assert.deepEqual(snap({ ...box, x: 702, y: 431 }, [], 8), { box: { ...box, x: 704, y: 432 }, guides: { x: undefined, y: undefined } });
  assert.equal(snapEdge("x", 392, [other], 8).at, 390);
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

test("what is turned is caught, moved and pulled where it is seen", () => {
  const flat = { x: 400, y: 200, width: 400, height: 200 };
  const turned = { ...flat, corners: [{ x: 700, y: 100 }, { x: 700, y: 500 }, { x: 500, y: 500 }, { x: 500, y: 100 }] };
  assert.ok(covers(flat, { x: 420, y: 300 }) && !covers(turned, { x: 420, y: 300 }));
  assert.ok(covers(turned, { x: 600, y: 120 }) && !covers(flat, { x: 600, y: 120 }));
  assert.deepEqual(seen(turned), { x: 500, y: 100, width: 200, height: 400 });
  const own = axesOf(turned);
  assert.deepEqual(into(own, { x: 0, y: 50 }), { x: 50, y: 0 });
  // its right side, seen at the bottom, goes down by 100: the top stays where it was seen
  const pull = pulled(turned, { ...flat, width: 500 }, own, axesOf());
  assert.deepEqual([pull.x, pull.y, pull.width, pull.corners], [350, 250, 500, [{ x: 700, y: 100 }, { x: 700, y: 600 }, { x: 500, y: 600 }, { x: 500, y: 100 }]]);
});

test("a class for when something is missing is not counted on", () => {
  const model = parse('<style>.a { width: 10px } .b { width: 20px } .c { width: 30px }</style><p class="a {{#x}}b{{/x}} {{^x}}c{{/x}}">x</p>');
  assert.deepEqual(model.nodes[1].classes, ["a", "b"]);
  assert.equal(valueOf(model, model.nodes[1], "width"), "20px");
});

test("borders and transforms count for what is placed in them, and can be taken away", () => {
  const model = parse('<style>.a { border: 10px solid white } .b { transform: rotate(3deg) }</style><div class="a" style="position: relative"><p>x</p></div><div class="b"><p>y</p></div><div class="b"></div>');
  const [, a, x, b, y] = model.nodes;
  const boxes = new Map([[a, { x: 100, y: 100, width: 300, height: 200 }], [b, CARD]]);
  assert.deepEqual(roomOf(model, x, boxes), { x: 110, y: 110, width: 280, height: 180 });
  assert.equal(frameOf(model, y), b);
  assert.ok(!change(model, a, { border: null }).includes("solid"));
  // two share the rule: only one is straightened
  const straight = parse(change(model, b, { transform: null }));
  assert.deepEqual([3, 5].map((i) => valueOf(straight, straight.nodes[i], "transform")), ["none", "rotate(3deg)"]);
});

test("words of a line are part of it", () => {
  const model = parse('<p class="a">Made <span class="b">fast</span></p>');
  const [, line, words] = model.nodes;
  assert.equal(line.words, "Made fast");
  assert.ok(!canMove(words, line, "before") && !canMove(line, words, "inside"));
  assert.equal(duplicate(model, words).text, model.text);
  assert.match(add(model, "box", words), /<\/p>\n<div class="box">/);
  assert.equal(valueOf(model, words, "letter-spacing"), "0");
});
