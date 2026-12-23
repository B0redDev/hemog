import { CARD, PIECES, add, canMove, change as changed, describe, duplicate, frameOf, growth, isFree, lineOf, linesOf, locate, marked, move, nodeAt, nudge, parse, placeAt, remove, resize, takes, valueOf, within } from "./model.js";
import { DATA, LOGO, samples } from "./samples.js";
import { dropAt, snap, snapEdge } from "./snap.js";

const $ = (id) => document.getElementById(id);
const el = (tag, attributes = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), attributes);
  element.append(...children);
  return element;
};
// ?live: the template is a file that `hemog preview` serves and saves
const live = new URLSearchParams(location.search).has("live");
const template = $("template");

const LONG = "Everything we learned, broke, rebuilt and measured while moving ten years of photo-heavy social cards from a headless browser to a tiny engine that fits inside a worker, and why we would gladly do all of it again next year";
const STARTS = { cover: "Big photo", article: "Half and half", poster: "Framed", words: "Only words", wall: "Photo wall" };
const FIRST = "cover";

let model = parse("");
let chosen = 0; // the element being changed, by its place in model.nodes
let places = []; // where the elements are on the card
let place; // of the last error, in the text

// --- What is drawn

const content = await samples();
const own = {};
const wide = content.items[0].photo;

function brand() {
  const colors = Object.fromEntries(["background", "text", "accent"].map((id) => [id, $(id).value]));
  return { ...colors, logo: own.logo ?? LOGO, ...(own.font && { font: own.font }) };
}

const items = () => {
  const photo = { wide, tall: content.portraitPhoto, own: own.photo }[document.querySelector('[name="photo"]:checked').value];
  return [{ ...content.items[0], photo }, ...content.items.slice(1)];
};
const full = () => ({ title: $("title").value, items: items(), data: { ...DATA, author: "Ada Lovelace", avatar: content.avatar }, brand: brand() });

/** The cards that show whether a template holds up. */
const CASES = {
  normal: { label: "Yours", options: full },
  short: { label: "Short title", options: () => ({ ...full(), title: "Hello" }) },
  long: { label: "Very long title", options: () => ({ ...full(), title: LONG }) },
  photoless: { label: "No photo", options: () => ({ ...full(), items: [] }) },
  bare: { label: "Only a title", options: () => ({ title: $("title").value, items: [], data: {}, brand: { ...brand(), logo: undefined } }) },
};
let shown = "normal";
const due = new Set(); // the cases, and the starts as "start:name", still to draw
const starts = {};
let worker, job, ready, deadline;

function drawAll() {
  for (const name of Object.keys(CASES)) due.add(name);
  next();
}

/** One drawing at a time, the large card first: what changes meanwhile is drawn once, from the latest text. */
function next() {
  if (job || !due.size) return;
  job = due.has(shown) ? shown : due.values().next().value;
  due.delete(job);
  worker ??= spawn();
  const start = job.startsWith("start:") && starts[job.slice(6)];
  const options = start ? full() : CASES[job].options();
  worker.postMessage({ template: start || model.text, marked: job === shown ? marked(model) : undefined, options });
  if (ready) watch();
}

function spawn() {
  ready = false;
  const made = new Worker("worker.js", { type: "module" });
  made.onmessage = ({ data }) => {
    if (!data.ready) return finish(data);
    ready = true;
    if (job) watch();
  };
  made.onerror = () => stop("The engine couldn't run. Change something to try again.");
  return made;
}

function watch() {
  clearTimeout(deadline);
  deadline = setTimeout(stop, 5000, "Drawing took over 5 seconds, so it was stopped. Change the template to try again.");
}

function stop(error) {
  worker?.terminate();
  worker = undefined;
  finish({ error });
}

async function put(image, jpeg) {
  const url = URL.createObjectURL(new Blob([jpeg], { type: "image/jpeg" }));
  // decoded before the swap, so that the card doesn't flash
  const decoded = new Image();
  decoded.src = url;
  await decoded.decode().catch(() => {});
  if (image.src) URL.revokeObjectURL(image.src);
  image.src = url;
}

async function finish({ jpeg, complete, ms, places: found, error }) {
  clearTimeout(deadline);
  const name = job;
  if (name === shown) {
    // what is wrong with this one is wrong with them all
    if (error) for (const other of Object.keys(CASES)) due.delete(other);
    report(error ?? (complete ? "" : "A photo couldn't be read, so the card is drawn without it."), Boolean(error));
    if (!error) {
      $("time").textContent = `Drawn in ${Math.round(ms)} ms. Click to choose, drag to move; click again for what is underneath.`;
      await put($("card"), jpeg);
      places = found;
      outline();
      sizeDrawn();
    }
  }
  if (!error) {
    const image = document.querySelector(`[data-draw="${name}"] img`);
    if (image) await put(image, jpeg.slice());
  }
  job = undefined;
  next();
}

/** Shows what is wrong, where, and how to mend it. */
function report(message, broken) {
  document.body.classList.toggle("stale", broken);
  // rewriting the same text would have screen readers announce it again
  if ($("error").textContent !== message) $("error").textContent = message;
  place = broken ? locate(model, message) : undefined;
  $("fix").hidden = !place;
  if (place) {
    $("goto").textContent = `Go to line ${lineOf(model.text, place.from)}`;
    $("mend").hidden = !place.meant;
    $("mend").textContent = `Use ${place.meant}`;
  }
  paintLines();
}

/** Lists the names the template uses that have nothing to show, since a misspelt one is otherwise silent. */
function listEmpty() {
  const { title, items, data, brand } = full();
  const names = { title, items, cover: items[0].photo, logo: brand.logo, ...data };
  const found = new Set();
  const open = [];
  for (const [, mark, name] of model.text.matchAll(/\{\{\s*([#^/!]?)\s*([^{}]*?)\s*\}\}/g)) {
    if (mark === "!") continue;
    if (mark === "/") {
      open.pop();
      continue;
    }
    const ofItem = open.includes("items") && ["title", "badge", "photo"].includes(name);
    const value = name.split(".").reduce((at, key) => (at != null && Object.hasOwn(at, key) ? at[key] : undefined), names);
    const nothing = value == null || value === false || value === "" || (Array.isArray(value) && !value.length);
    if (name !== "." && !ofItem && nothing) found.add(`{{${name}}}`);
    if (mark) open.push(mark === "#" ? name : "");
  }
  const message = found.size ? `Empty in this card: ${[...found].join(", ")}` : "";
  $("empty").textContent = message;
  $("empty").hidden = !message;
}

// --- Changing the text

const past = [];
const future = [];
let last = { kind: "", at: 0 };
let stored = ""; // what the file holds

/** Puts a new text everywhere. Changes of the same `kind` in quick succession are undone together. */
function change(text, kind = "") {
  if (text === model.text) return;
  const now = Date.now();
  if (!kind || kind !== last.kind || now - last.at > 1000) past.push({ text: model.text, chosen });
  last = { kind, at: now };
  future.length = 0;
  show(text);
}

/** `index` is the element to choose, by default the one that was. */
function show(text, index) {
  const tag = model.nodes[chosen]?.tag;
  model = parse(text);
  if (template.value !== text) template.value = text;
  // the field has its own idea of line endings
  if (template.value !== text) model = parse(template.value);
  if (index !== undefined) chosen = index;
  else if (model.nodes[chosen]?.tag !== tag) chosen = 0;
  if (!live) sessionStorage.setItem("hemog-text", model.text);
  refresh();
  listEmpty();
  drawAll();
}

function refresh() {
  $("undo").disabled = !past.length;
  $("redo").disabled = !future.length;
  if (live) $("saved").textContent = model.text === stored ? "saved" : "not saved";
  paint();
  listLayers();
  listControls();
  outline();
}

function travel(from, to) {
  const step = from.pop();
  if (!step) return;
  to.push({ text: model.text, chosen });
  last = { kind: "", at: 0 };
  show(step.text, step.chosen);
}

function choose(index, { scroll = true } = {}) {
  chosen = index;
  tab("design");
  listLayers();
  listControls();
  outline();
  paintLines();
  if (scroll) toLine(Math.min(...linesOf(model, model.nodes[chosen])));
}

// --- The card, and the elements on it

function outline(near) {
  const box = ({ x, y, width, height }, kind = "") => {
    const mark = el("i", { className: kind });
    Object.assign(mark.style, { left: `${x / 12}%`, top: `${y / 6.3}%`, width: `${width / 12}%`, height: `${height / 6.3}%` });
    return mark;
  };
  if (drag?.moved) {
    const { x, y } = drag.guides ?? {};
    const lines = [x !== undefined && { ...CARD, x: Math.min(x, 1198), width: 2 }, y !== undefined && { ...CARD, y: Math.min(y, 628), height: 2 }].filter(Boolean);
    return $("over").replaceChildren(box(drag.box, drag.free || drag.grip ? "chosen" : "ghost"), ...lines.map((line) => box(line, "guide")), ...(drag.drop ? [box(drag.drop.line, "drop")] : []));
  }
  const of = (index) => (index ? places.filter(({ mark }) => +mark === index) : [CARD]);
  const node = model.nodes[chosen];
  const own = of(chosen).map((place) => box(place, movable(node) ? "chosen" : ""));
  if (own.length === 1 && movable(node)) own[0].append(...grips(node));
  $("over").replaceChildren(...own, ...(near === undefined || near === chosen ? [] : of(near).map((place) => box(place, "near"))));
}

/** The squares that resize, on the sides an element grows towards. A text has as many lines as it needs. */
function grips(node) {
  const { x, y } = growth(model, node);
  return (node.words ? ["x"] : ["x", "y", "xy"]).map((axis) => {
    const grip = el("b");
    grip.dataset.grip = axis;
    if (axis.includes("x")) grip.style[x > 0 ? "right" : "left"] = "-6px";
    if (axis.includes("y")) grip.style[y > 0 ? "bottom" : "top"] = "-6px";
    return grip;
  });
}

/** A point of the screen in pixels of the card, and how many of those a pixel of the screen is. */
function onCard({ clientX, clientY }) {
  const { left, top, width } = $("over").getBoundingClientRect();
  const scale = 1200 / width;
  return { x: (clientX - left) * scale, y: (clientY - top) * scale, scale };
}

/** The elements under a point of the card, the topmost first, and the card itself last. */
function under({ clientX, clientY }) {
  const { x, y } = onCard({ clientX, clientY });
  const found = places.filter((box) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height).map(({ mark }) => +mark);
  return [...new Set(found.reverse()), 0];
}

let clicked = { x: -99, y: -99 };
let drag; // what is being dragged on the card
let dragged = false; // the click that ends a drag isn't one
$("over").addEventListener("pointermove", (event) => {
  if (drag) dragTo(event);
  else if (event.pointerType === "mouse") outline(under(event)[0]);
});
$("over").addEventListener("pointerleave", () => outline());
$("over").addEventListener("click", (event) => {
  if (dragged) return;
  const found = under(event);
  const again = Math.hypot(event.clientX - clicked.x, event.clientY - clicked.y) < 6;
  clicked = { x: event.clientX, y: event.clientY };
  choose(again ? found[(found.indexOf(chosen) + 1) % found.length] : found[0]);
});

const boxOf = (node) => (node.tag === "body" ? CARD : places.find(({ mark }) => +mark === model.nodes.indexOf(node)));
const movable = (node) => node.tag !== "body" && node.tag !== "hemog-wall";

/** What moves when an element is dragged: not a photo that fills its box, nor a shade across it, but the box. */
function mover(index) {
  for (let node = model.nodes[index]; node; node = node.parent) {
    const box = movable(node) && boxOf(node);
    if (!box) return;
    const frame = isFree(model, node) && boxOf(frameOf(model, node));
    if (!frame || node.words) return node;
    const spans = [box.width >= frame.width - 1, box.height >= frame.height - 1];
    const bare = takes(node) && node !== model.nodes[chosen] && !model.nodes.some(({ parent }) => parent === node);
    if (bare ? !spans.includes(true) : spans.includes(false)) return node;
  }
}

$("over").addEventListener("pointerdown", (event) => {
  dragged = false;
  if (event.button || drag || !event.isPrimary) return;
  const grip = event.target.dataset.grip;
  // a finger scrolls the page, unless it is on what is chosen
  if (event.pointerType !== "mouse" && !event.target.closest(".chosen")) return;
  const found = under(event);
  const node = grip ? model.nodes[chosen] : mover(found.includes(chosen) && chosen ? chosen : found[0]);
  if (!node) return;
  $("over").setPointerCapture(event.pointerId);
  drag = { node, grip, from: onCard(event), model, start: boxOf(node), box: boxOf(node), frame: boxOf(frameOf(model, node)), free: isFree(model, node), text: model.text };
  // what lines up with it: not what moves along, nor what is as large as the card
  drag.others = model.nodes.filter((other) => other.parent && boxOf(other) && !within(other, node) && !within(node, other)).map(boxOf).filter(({ width, height }) => width < 1200 || height < 630);
  drag.boxes = new Map(model.nodes.filter(boxOf).map((other) => [other, boxOf(other)]));
});

function dragTo(event) {
  const at = onCard(event);
  const by = { x: at.x - drag.from.x, y: at.y - drag.from.y };
  if (!drag.moved) {
    if (Math.hypot(by.x, by.y) < 4 * at.scale) return;
    drag.moved = true;
    choose(model.nodes.indexOf(drag.node), { scroll: false });
  }
  const { node, start, frame, others, grip, free } = drag;
  // Alt lets it go anywhere
  const reach = event.altKey ? 0 : 8 * at.scale;
  if (grip) {
    const size = {};
    drag.box = { ...start };
    drag.guides = {};
    const grows = growth(drag.model, node);
    for (const [axis, length] of [["x", "width"], ["y", "height"]]) {
      if (!grip.includes(axis)) continue;
      const edge = start[axis] + (grows[axis] > 0 ? start[length] : 0) + by[axis];
      const pulled = reach ? snapEdge(axis, edge, others, reach) : { by: 0 };
      size[length] = Math.max(8, Math.round(start[length] + grows[axis] * (by[axis] + pulled.by)));
      drag.guides[axis] = pulled.at;
      drag.box[length] = size[length];
      if (grows[axis] < 0) drag.box[axis] = start[axis] + start[length] - size[length];
    }
    if (event.shiftKey && grip === "xy") {
      size.height = drag.box.height = Math.round((size.width * start.height) / start.width);
      if (grows.y < 0) drag.box.y = start.y + start.height - size.height;
      drag.guides.y = undefined;
    }
    drag.text = resize(drag.model, node, start, frame, size);
    preview(drag.text);
  } else if (free) {
    const moved = { ...start, x: start.x + by.x, y: start.y + by.y };
    const { box, guides } = reach ? snap(moved, others, reach) : { box: moved };
    Object.assign(drag, { box, guides, text: placeAt(drag.model, node, box, frame) });
    preview(drag.text);
  } else {
    drag.box = { ...start, x: start.x + by.x, y: start.y + by.y };
    drag.drop = dropAt(drag.model, node, at, drag.boxes);
  }
  outline();
}

/** Draws the large card alone, while something is still moving. */
function preview(text) {
  model = parse(text);
  due.clear();
  due.add(shown);
  next();
}

/** Ends a drag, and keeps what it did or not. */
function release(keep) {
  if (!drag) return;
  const done = drag;
  drag = undefined;
  dragged = Boolean(done.moved);
  if (!done.moved) return;
  model = done.model;
  if (keep && done.drop) return moved(move(model, done.node, done.drop.target, done.drop.where));
  if (keep && done.text !== model.text) return change(done.text);
  outline();
  drawAll();
}
$("over").addEventListener("pointerup", () => release(true));
$("over").addEventListener("pointercancel", () => release(false));
// a second drawing of the same photo isn't what a drag is for
$("over").addEventListener("dragstart", (event) => event.preventDefault());

/** Takes a text in which an element has another index, and stays on that element. */
function moved({ text, index }) {
  const inTree = $("tree").contains(document.activeElement);
  places = []; // they are those of the old order
  change(text);
  choose(index, { scroll: false });
  if (inTree) $("tree").querySelector(`[data-node="${index}"]`).focus();
}

/** Takes the chosen element out of the order, and leaves it where it is. A text on several lines keeps them. */
function free() {
  const node = model.nodes[chosen];
  const box = boxOf(node);
  const lines = box && node.words ? box.height / (box.size * parseFloat(now("line-height"))) : 1;
  const size = (name) => (box && (now(name).endsWith("%") || (name === "width" && now(name) === "auto" && lines > 1.5)) ? { [name]: `${Math.ceil(box[name])}px` } : {});
  const out = parse(changed(model, node, { position: "absolute", ...size("width"), ...size("height") }));
  change(box ? placeAt(out, out.nodes[chosen], box, boxOf(frameOf(model, node))) : out.text);
}

/** Swaps the chosen element with the one before (-1) or after (1) it. */
function step(by) {
  const node = model.nodes[chosen];
  const beside = model.nodes.filter(({ parent }) => parent === node.parent);
  const target = beside[beside.indexOf(node) + by];
  if (node.parent && target) moved(move(model, node, target, by < 0 ? "before" : "after"));
}

/** Another one of the chosen element; a free one a little to the side, or it would hide the first. */
function copy() {
  const node = model.nodes[chosen];
  const box = boxOf(node);
  const twin = duplicate(model, node);
  if (twin.text === model.text) return;
  if (box && isFree(model, node)) {
    const now = parse(twin.text);
    twin.text = nudge(now, now.nodes[twin.index], { x: 24, y: 24 }, box, boxOf(frameOf(model, node)));
  }
  moved(twin);
}

function drop() {
  const node = model.nodes[chosen];
  const parent = Math.max(0, model.nodes.indexOf(node.parent));
  change(remove(model, node));
  choose(parent, { scroll: false });
  $("tree").querySelector(`[data-node="${parent}"]`).focus();
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") return release(false);
  const on = document.activeElement;
  if (drag || !chosen || document.querySelector("dialog[open]") || (on !== document.body && !on.closest("#tree"))) return;
  const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key] ?? [];
  const node = model.nodes[chosen];
  if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "d") copy();
  else if (event.ctrlKey || event.metaKey) return;
  else if (["Delete", "Backspace"].includes(event.key)) drop();
  else if (x === undefined) return;
  else if (event.altKey || !isFree(model, node)) step(x || y);
  else if (boxOf(node)) {
    const far = event.shiftKey ? 10 : 1;
    change(nudge(model, node, { x: x * far, y: y * far }, boxOf(node), boxOf(frameOf(model, node))), `nudge ${chosen}`);
  }
  event.preventDefault();
});

function listLayers() {
  const rows = model.nodes.map((node, i) => {
    const { label, detail } = describe(node);
    const grip = el("i", { className: "grip" });
    const button = el("button", { type: "button" }, el("em", {}, label), el("span", {}, detail), ...(movable(node) ? [grip] : []));
    button.dataset.node = i;
    button.setAttribute("aria-pressed", i === chosen);
    button.style.paddingLeft = `${0.5 + node.depth * 0.75}rem`;
    return el("li", {}, button);
  });
  const focused = document.activeElement?.dataset.node;
  $("tree").replaceChildren(...rows);
  if (focused) $("tree").querySelector(`[data-node="${focused}"]`)?.focus();
}
let row; // what is being dragged in the list
$("tree").addEventListener("pointerdown", (event) => {
  dragged = false;
  const button = event.target.closest("button");
  // a finger scrolls the list, unless it is on the dots
  if (event.button || !button || !movable(model.nodes[button.dataset.node]) || (event.pointerType !== "mouse" && !event.target.closest(".grip"))) return;
  row = { node: model.nodes[button.dataset.node], y: event.clientY };
  if (event.pointerType !== "mouse") event.target.setPointerCapture(event.pointerId);
});
addEventListener("pointermove", (event) => {
  if (!row || (!row.moved && Math.abs(event.clientY - row.y) < 5)) return;
  row.moved = true;
  $("tree").classList.add("sorting");
  $("tree").querySelector(`[data-node="${model.nodes.indexOf(row.node)}"]`).classList.add("moving");
  row.to = undefined;
  const button = document.elementFromPoint(event.clientX, event.clientY)?.closest("#tree button");
  if (button) {
    const target = model.nodes[button.dataset.node];
    const { top, height } = button.getBoundingClientRect();
    const part = (event.clientY - top) / height;
    const inside = canMove(row.node, target, "inside");
    const where = target.tag === "body" || (inside && part > 0.3 && part < 0.7) ? "inside" : part < 0.5 ? "before" : "after";
    if (canMove(row.node, target, where)) row.to = { target, where };
  }
  for (const other of $("tree").querySelectorAll("button")) delete other.dataset.drop;
  if (!row.to) return;
  const { target, where } = row.to;
  // after an element is after all there is in it
  const last = where === "after" ? model.nodes.findLastIndex((node) => within(node, target)) : model.nodes.indexOf(target);
  const line = $("tree").querySelector(`[data-node="${last}"]`);
  line.dataset.drop = where;
  line.style.setProperty("--in", `${0.5 + target.depth * 0.75}rem`);
});
function letGo(keep) {
  if (!row) return;
  const { node, to, moved: done } = row;
  row = undefined;
  dragged = Boolean(done);
  $("tree").classList.remove("sorting");
  $("tree").querySelector(".moving")?.classList.remove("moving");
  for (const other of $("tree").querySelectorAll("button")) delete other.dataset.drop;
  if (!keep || !to) return;
  const put = move(model, node, to.target, to.where);
  const [was, frame] = [frameOf(model, node), frameOf(model, { parent: to.where === "inside" ? to.target : to.target.parent })];
  // what is placed freely stays where it is seen, also in another box
  if (isFree(model, node) && frame !== was && boxOf(node) && boxOf(frame)) {
    const now = parse(put.text);
    put.text = placeAt(now, now.nodes[put.index], boxOf(node), boxOf(frame));
  }
  moved(put);
}
addEventListener("pointerup", () => letGo(true));
addEventListener("pointercancel", () => letGo(false));
addEventListener("keydown", (event) => event.key === "Escape" && letGo(false));
$("tree").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (button && !dragged) choose(+button.dataset.node);
});

$("add").append(...Object.entries(PIECES).map(([value, { label }]) => el("option", { value }, label)));
$("add").addEventListener("change", () => {
  const kind = $("add").value;
  $("add").value = "";
  const known = new Set(model.nodes.map(({ tag, classes }) => `${tag}.${classes}`));
  const text = add(model, kind, chosen ? model.nodes[chosen] : undefined);
  const added = parse(text).nodes.findIndex(({ tag, classes }) => !known.has(`${tag}.${classes}`));
  change(text);
  if (added > 0) choose(added);
});

// --- The controls

/** Sets properties of the chosen element, one after the other. A value of null takes it away. */
function apply(pairs) {
  change(changed(model, model.nodes[chosen], pairs), `${chosen} ${Object.keys(pairs)}`);
}

const now = (name) => valueOf(model, model.nodes[chosen], name);
let count = 0;
const field = (label, ...inside) => el("label", { className: "field" }, label, ...inside);
const group = (label, inside) => {
  const id = `group-${count++}`;
  inside.setAttribute("role", "group");
  inside.setAttribute("aria-labelledby", id);
  return el("div", { className: "field" }, el("span", { id }, label), inside);
};

function range(label, name, { min, max, step = 1, unit = "px", start = min, empty }) {
  const value = parseFloat(now(name));
  const says = (value) => (Number.isNaN(value) ? empty : `${+value.toFixed(2)}${unit}`);
  const out = el("b", { id: `drawn-${name}` }, says(value));
  const input = el("input", { type: "range", min: Math.min(min, value || min), max: Math.max(max, value || max), step, value: Number.isNaN(value) ? start : value });
  input.dataset.control = name;
  input.addEventListener("input", () => {
    out.textContent = says(+input.value);
    apply({ [name]: `${+input.value}${unit}` });
  });
  return field("", el("span", { className: "pair" }, label, out), input);
}

/** Buttons of which one is on. `options` are label and the properties it sets, or what it does. */
function choice(label, options) {
  const buttons = options.map(([text, pairs, on]) => {
    const button = el("button", { type: "button" }, text);
    button.dataset.control = `${label} ${text}`;
    button.setAttribute("aria-pressed", on);
    button.addEventListener("click", () => (typeof pairs === "function" ? pairs() : apply(pairs)));
    return button;
  });
  return group(label, el("div", { className: "seg" }, ...buttons));
}

const pick = (label, name, options) => choice(label, options.map(([text, value]) => [text, { [name]: value }, now(name) === value]));

/** A length to type: a number of pixels, a percentage where it can be one, or nothing for `auto`. */
function length(label, value, put, { percent = false } = {}) {
  const input = el("input", { value: value === "auto" ? "" : value.replace(/px$/, ""), inputMode: "decimal", autocomplete: "off", placeholder: "auto" });
  input.dataset.control = label;
  const send = () => {
    const text = input.value.trim();
    if (!text) return put("auto");
    const [, number, unit] = text.match(/^(-?\d+(?:\.\d+)?)\s*(px|%)?$/) ?? [];
    if (number && (unit !== "%" || percent)) put(`${number}${unit ?? "px"}`);
  };
  input.addEventListener("input", send);
  input.addEventListener("keydown", (event) => {
    const by = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const text = input.value.trim() || "0";
    input.value = text.replace(/^-?\d+(\.\d+)?/, (number) => +(+number + by * (event.shiftKey ? 10 : 1)).toFixed(2));
    send();
  });
  return field(label, input);
}

/** The first of the lengths of `margin`, or the third. */
function edge(label, index) {
  const value = now("margin").split(/\s+/);
  const [top, right = top, bottom = top, left = right] = value;
  const all = [top, right, bottom, left];
  return length(label, all[index] === "0" ? "" : all[index], (put) => {
    all[index] = put === "auto" ? "0" : put;
    apply({ margin: all.join(" ") });
  });
}

function hexOf(value) {
  const brandColor = value.match(/^var\(--(background|text|accent)\)$/)?.[1];
  if (brandColor) return $(brandColor).value;
  if (/^#[\da-f]{6}/i.test(value)) return value.slice(0, 7);
  if (/^#[\da-f]{3}$/i.test(value)) return value.replace(/[\da-f]/gi, "$&$&");
  return value === "white" ? "#ffffff" : "#000000";
}

function color(label, name, { none = false } = {}) {
  const value = now(name);
  const swatch = (title, put, shade) => {
    const button = el("button", { type: "button", title, className: put === "transparent" ? "none" : "" });
    button.dataset.control = `${name} ${title}`;
    button.setAttribute("aria-label", title);
    button.setAttribute("aria-pressed", value === put);
    if (shade) button.style.background = shade;
    button.addEventListener("click", () => apply({ [name]: put }));
    return button;
  };
  const any = el("input", { type: "color", value: hexOf(value), title: "Any color" });
  any.setAttribute("aria-label", "Any color");
  any.dataset.control = `${name} any`;
  any.addEventListener("input", () => apply({ [name]: any.value }));
  const swatches = ["background", "text", "accent"].map((id) => swatch(`Your ${id} color`, `var(--${id})`, $(id).value));
  return group(label, el("div", { className: "colors" }, ...(none ? [swatch("None", "transparent")] : []), ...swatches, swatch("White", "white", "#fff"), swatch("Black", "black", "#000"), any));
}

/** How a picture is printed, and in what ink. */
function dots(ink = true) {
  const size = now("--dither");
  const options = [["As it is", "none"], ["Fine", "2px"], ["Dots", "4px"], ["Large", "8px"]].map(([label, value]) => [label, { "--dither": value }, size === value || (value === "none" && size === "0")]);
  return [choice("Print", options), ...(ink && size !== "none" ? [color("Ink", "color")] : [])];
}

const set_ = (title, ...inside) => el("fieldset", {}, el("legend", {}, title), ...inside);

function controls(node) {
  if (node.tag === "hemog-wall") {
    const shape = node.attributes.shape;
    const buttons = [["Tall photos", "portrait"], ["Wide photos", "landscape"]].map(([label, value]) => {
      const button = el("button", { type: "button" }, label);
      button.dataset.control = value;
      button.setAttribute("aria-pressed", (shape?.value ?? "portrait") === value);
      button.addEventListener("click", () => {
        const at = node.at + 1 + node.tag.length;
        change(shape ? model.text.slice(0, shape.from) + value + model.text.slice(shape.to) : `${model.text.slice(0, at)} shape="${value}"${model.text.slice(at)}`);
      });
      return button;
    });
    return [group("Shape", el("div", { className: "seg" }, ...buttons)), ...dots(), el("p", { className: "hint" }, "The photos of your latest items, always behind the rest.")];
  }
  const text = Boolean(node.words);
  const image = node.tag === "img";
  const flex = now("display") === "flex";
  const column = now("flex-direction") === "column";
  const loose = isFree(model, node);
  const out = [];
  if (image) out.push(set_("Picture", ...dots()));
  if (text) {
    const clamp = now("line-clamp");
    out.push(
      set_(
        "Text",
        range("Size", "font-size", { min: 12, max: 160 }),
        choice("Lines at most", [["Any", { "line-clamp": null }, !clamp], ...["1", "2", "3", "4"].map((n) => [n, { "line-clamp": n }, clamp === n])]),
        // only what has a limit of lines needs to shrink
        ...(clamp ? [range("Shrinks down to", "--min-font-size", { min: 12, max: 160, start: parseFloat(now("font-size")), empty: "never" })] : []),
        range("Line spacing", "line-height", { min: 0.9, max: 1.8, step: 0.05, unit: "" }),
        color("Color", "color"),
        choice("Weight", [["Regular", { "font-weight": "400" }, ["400", "normal"].includes(now("font-weight"))], ["Bold", { "font-weight": "700" }, ["700", "bold"].includes(now("font-weight"))]]),
        pick("Align", "text-align", [["Left", "left"], ["Center", "center"], ["Right", "right"]]),
        pick("Letters", "text-transform", [["As written", "none"], ["CAPITALS", "uppercase"]]),
      ),
    );
  }
  if (!text && !image) {
    out.push(
      set_(
        "What is inside",
        choice("Goes", [["Down", { display: "flex", "flex-direction": "column" }, flex && column], ["Across", { display: "flex", "flex-direction": "row" }, flex && !column], ["Freely", { display: "block" }, !flex]]),
        ...(flex
          ? [
              pick(column ? "Up and down" : "Left and right", "justify-content", [["Start", "flex-start"], ["Middle", "center"], ["End", "flex-end"], ["Apart", "space-between"]]),
              pick(column ? "Left and right" : "Up and down", "align-items", [["Start", "flex-start"], ["Middle", "center"], ["End", "flex-end"], ["Fill", "stretch"]]),
              range("Space between", "gap", { min: 0, max: 120 }),
            ]
          : []),
        ...(/\s/.test(now("padding")) ? [] : [range("Space around", "padding", { min: 0, max: 160 })]),
      ),
    );
  }
  if (!image) {
    const value = now("background");
    const gradient = value.startsWith("linear-gradient");
    out.push(set_("Background", color("Color", "background", { none: node.tag !== "body" }), ...(gradient ? [el("p", { className: "hint" }, "Now a gradient: change its colors in the code."), ...dots(false)] : [])));
  }
  if (node.tag === "body") return out;
  out.push(
    set_(
      "Size and place",
      el("div", { className: "sides" }, length("Width", now("width"), (put) => apply({ width: put }), { percent: true }), length("Height", now("height"), (put) => apply({ height: put }), { percent: true })),
      ...(text ? [] : [range("Round corners", "border-radius", { min: 0, max: image && now("border-radius").endsWith("%") ? 50 : 100, unit: now("border-radius").endsWith("%") ? "%" : "px" })]),
      choice("Place", [["In order", { position: "static" }, !loose], ["Anywhere", free, loose]]),
      el(
        "div",
        { className: "sides" },
        ...(loose
          ? ["Top", "Right", "Bottom", "Left"].map((side) => length(`From ${side.toLowerCase()}`, now(side.toLowerCase()) || "auto", (put) => apply({ [side.toLowerCase()]: put })))
          : [edge("Space above", 0), edge("Space below", 2)]),
      ),
    ),
  );
  return out;
}

/** Text that had to shrink says so. */
function sizeDrawn() {
  const out = $("drawn-font-size");
  const drawn = places.find(({ mark }) => +mark === chosen)?.size;
  const asked = Math.round(parseFloat(now("font-size")));
  if (out && drawn) out.textContent = drawn < asked ? `${asked}px, here ${drawn}px` : `${asked}px`;
}

function listControls() {
  const node = model.nodes[chosen];
  // rebuilt after each change: whoever is using one keeps it, and keeps typing where they were
  const active = document.activeElement?.closest("#design") && document.activeElement;
  if (active?.matches('input[type="range"], input[type="color"], input:not([type])') && $("design").dataset.node === `${chosen}`) return sizeDrawn();
  const { label } = describe(node);
  const top = el("div", { className: "what" }, el("h2", {}, label));
  if (chosen) {
    const button = (label, title, act) => {
      const button = el("button", { type: "button", title }, label);
      button.dataset.control = title;
      button.setAttribute("aria-label", title);
      button.addEventListener("click", act);
      return button;
    };
    const wall = node.tag === "hemog-wall";
    top.append(el("div", { className: "acts" }, ...(wall ? [] : [button("↑", "Move up", () => step(-1)), button("↓", "Move down", () => step(1)), button("Duplicate", "Duplicate", copy)]), button("Remove", "Remove", drop)));
  }
  const control = active?.dataset.control;
  $("design").dataset.node = chosen;
  $("design").replaceChildren(top, ...controls(node));
  if (control) $("design").querySelector(`[data-control="${CSS.escape(control)}"]`)?.focus();
  sizeDrawn();
}
// a control that was left alone while in use catches up when it is let go
$("design").addEventListener("focusout", () => setTimeout(() => !$("design").contains(document.activeElement) && listControls()));

function tab(name) {
  for (const button of document.querySelectorAll("[data-tab]")) button.setAttribute("aria-pressed", button.dataset.tab === name);
  $("design").hidden = name !== "design";
  $("content").hidden = name !== "content";
}
for (const button of document.querySelectorAll("[data-tab]")) button.addEventListener("click", () => tab(button.dataset.tab));

// --- The code

/** The text in pieces of one kind each. */
function* tokens(text) {
  const all = /(<!--[\s\S]*?(?:-->|$))|(\{\{[^}]*(?:\}\}|$))|(<style\b[^>]*>)([\s\S]*?)(?=<\/style|$)|(<\/?[\w-]+)|([^<{]+|[<{])/gi;
  const css = /(\/\*[\s\S]*?(?:\*\/|$))|([\w-]+)(\s*:)([^;}]*)|([^{}/;]+(?=\{))|([\s\S])/g;
  for (const [, note, slot, style, rules, tag, rest] of text.matchAll(all)) {
    if (note) yield ["note", note];
    if (slot) yield ["slot", slot];
    if (tag) yield ["tag", tag];
    if (rest) yield ["", rest];
    if (!style) continue;
    yield ["tag", style];
    for (const [, note, name, colon, value, selector, other] of rules.matchAll(css)) {
      if (note) yield ["note", note];
      if (selector) yield ["tag", selector];
      if (other) yield ["", other];
      if (name) {
        yield ["name", name];
        yield ["", colon];
        yield ["value", value];
      }
    }
  }
}

function paint() {
  const lines = [el("div")];
  for (const [kind, text] of tokens(model.text)) {
    for (const [i, part] of text.split("\n").entries()) {
      if (i) lines.push(el("div"));
      if (part) lines.at(-1).append(kind ? el("i", { className: kind }, part) : part);
    }
  }
  $("paint").replaceChildren(...lines);
  paintLines();
}

function paintLines() {
  const node = model.nodes[chosen];
  const on = linesOf(model, node);
  const bad = place && lineOf(model.text, place.from);
  for (const [i, line] of [...$("paint").children].entries()) line.className = i + 1 === bad ? "bad" : on.has(i + 1) ? "on" : "";
  const rule = Math.min(...on);
  $("brief").textContent = Number.isFinite(rule) ? model.text.split("\n")[rule - 1].trim() : "";
}

function toLine(line) {
  if ($("sheet").hidden || !Number.isFinite(line)) return;
  const at = $("paint").children[line - 1];
  const { offsetTop, offsetHeight } = at;
  const { scrollTop, clientHeight } = $("sheet");
  const top = offsetTop - $("sheet").offsetTop;
  if (top < scrollTop || top + offsetHeight > scrollTop + clientHeight) $("sheet").scrollTop = top - clientHeight / 3;
}

function openCode(open) {
  $("sheet").hidden = !open;
  $("toggle").setAttribute("aria-expanded", open);
  sessionStorage.setItem("hemog-code", open ? "1" : "");
}
$("toggle").addEventListener("click", () => {
  openCode($("sheet").hidden);
  toLine(Math.min(...linesOf(model, model.nodes[chosen])));
});

template.addEventListener("input", () => change(template.value, "typing"));
template.addEventListener("click", () => {
  if (template.selectionStart !== template.selectionEnd) return;
  const node = nodeAt(model, template.selectionStart);
  if (node) choose(model.nodes.indexOf(node), { scroll: false });
});
let leaving = false;
template.addEventListener("keydown", (event) => {
  if (event.key === "Tab" && !leaving && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
    event.preventDefault();
    template.setRangeText("  ", template.selectionStart, template.selectionEnd, "end");
    change(template.value, "typing");
  }
  leaving = event.key === "Escape" || (leaving && event.key === "Shift");
});
template.addEventListener("blur", () => (leaving = false));

$("goto").addEventListener("click", () => {
  openCode(true);
  template.focus({ preventScroll: true });
  template.setSelectionRange(place.from, place.to);
  toLine(lineOf(model.text, place.from));
});
$("mend").addEventListener("click", () => change(model.text.slice(0, place.from) + place.meant + model.text.slice(place.to)));

// --- The page

$("undo").addEventListener("click", () => travel(past, future));
$("redo").addEventListener("click", () => travel(future, past));
document.addEventListener("keydown", (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  const letter = event.key.toLowerCase();
  if (letter === "s") {
    event.preventDefault();
    $("save").click();
  }
  // what is typed in the content has the browser's own undo
  if (drag || !["z", "y"].includes(letter) || document.activeElement?.closest("#content") || document.querySelector("dialog[open]")) return;
  event.preventDefault();
  document.activeElement?.closest("#design")?.querySelector(":focus")?.blur();
  if (letter === "y" || event.shiftKey) travel(future, past);
  else travel(past, future);
});

$("cases").append(
  ...Object.entries(CASES).map(([name, { label }]) => {
    const button = el("button", { type: "button" }, el("img", { alt: "" }), label);
    button.dataset.draw = name;
    button.setAttribute("aria-pressed", name === shown);
    button.addEventListener("click", () => {
      shown = name;
      for (const other of $("cases").children) other.setAttribute("aria-pressed", other === button);
      due.add(name);
      next();
    });
    return button;
  }),
);

$("content").addEventListener("input", (event) => {
  if (event.target.type === "file") return;
  listEmpty();
  if (event.target.type === "color") listControls();
  drawAll();
});
for (const name of ["photo", "logo", "font"]) {
  $(`own-${name}`).addEventListener("change", async () => {
    const [file] = $(`own-${name}`).files;
    if (!file) return;
    own[name] = new Uint8Array(await file.arrayBuffer());
    if (name === "photo") {
      const radio = document.querySelector('[value="own"]');
      radio.disabled = false;
      radio.checked = true;
    }
    drawAll();
  });
}

const fetchStart = async (name) => {
  const response = await fetch(`../templates/${name}.html`).catch(() => null);
  return response?.ok ? response.text() : undefined;
};
async function openStarts() {
  $("starts").showModal();
  for (const [name, label] of Object.entries(STARTS)) {
    starts[name] ??= await fetchStart(name);
    if (!starts[name]) continue;
    if (!$("gallery").querySelector(`[data-draw="start:${name}"]`)) {
      const button = el("button", { type: "button" }, el("img", { alt: "" }), label);
      button.dataset.draw = `start:${name}`;
      button.addEventListener("click", () => {
        $("starts").close();
        change(starts[name]);
        choose(Math.max(0, model.nodes.findIndex(({ tag }) => tag === "h1")));
      });
      $("gallery").append(button);
    }
    due.add(`start:${name}`);
  }
  next();
}
$("start").addEventListener("click", openStarts);
$("help").addEventListener("click", () => $("guide").showModal());
for (const dialog of document.querySelectorAll("dialog")) dialog.addEventListener("click", (event) => event.target === dialog && dialog.close());

$("copy").addEventListener("click", async () => {
  const done = await navigator.clipboard.writeText(model.text).then(() => true, () => false);
  $("copy").textContent = done ? "Copied" : "Couldn't copy";
  setTimeout(() => ($("copy").textContent = "Copy"), 1500);
});

async function save() {
  if (!live) {
    const link = el("a", { href: URL.createObjectURL(new Blob([model.text], { type: "text/html" })), download: "card.html" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return;
  }
  const text = model.text;
  const response = await fetch("/file", { method: "PUT", body: text }).catch(() => null);
  if (!response?.ok) return void ($("saved").textContent = "couldn't be saved: is `hemog preview` still running?");
  stored = text;
  $("conflict").hidden = true;
  $("saved").textContent = model.text === stored ? "saved" : "not saved";
}
$("save").addEventListener("click", save);

openCode(Boolean(sessionStorage.getItem("hemog-code")));

if (live) {
  $("save").textContent = "Save";
  let disk;
  const take = () => {
    stored = disk;
    $("conflict").hidden = true;
    change(disk);
    refresh();
  };
  const load = async () => {
    const response = await fetch("/file").catch(() => null);
    // gone for a moment, or for good: what is here stays, and the next save brings it back
    if (!response?.ok) return void ($("saved").textContent = "The file can't be read.");
    $("name").textContent = decodeURIComponent(response.headers.get("x-file-name"));
    // as the field has it, or a file with Windows line endings would never look saved
    disk = (await response.text()).replace(/\r\n?/g, "\n");
    if (disk === stored && past.length) return;
    // changes here that aren't in the file are never thrown away
    if (model.text !== stored && model.text !== disk) return void ($("conflict").hidden = false);
    const first = !model.text;
    take();
    if (first) {
      past.length = 0;
      if (disk.trim()) choose(Math.max(0, model.nodes.findIndex(({ tag }) => tag === "h1")), { scroll: false });
      else openStarts();
      refresh();
    }
  };
  $("take").addEventListener("click", take);
  $("keep").addEventListener("click", () => {
    stored = disk;
    $("conflict").hidden = true;
    refresh();
  });
  addEventListener("beforeunload", (event) => model.text !== stored && event.preventDefault());
  const events = new EventSource("/events");
  // also after a reconnection, so that a save made meanwhile isn't missed
  events.onopen = load;
  events.addEventListener("change", load);
} else {
  show(sessionStorage.getItem("hemog-text") || (await fetchStart(FIRST)) || "<h1>{{title}}</h1>");
  choose(Math.max(0, model.nodes.findIndex(({ tag }) => tag === "h1")), { scroll: false });
}
