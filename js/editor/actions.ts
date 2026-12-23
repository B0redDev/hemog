// Everything that can be done to the template, to its file and to what is chosen.
import { drawAll, drawOne } from "./drawing.ts";
import { type Box, type Moved, type Node, type Place, type Where, add, canMove, change as changed, duplicate, frameOf, isFree, isInline, lift, move, nudge, parse, placeAt, remove, roomOf, within } from "./model.ts";
import { FILES, fromJson } from "./design.ts";
import { SAMPLE } from "./samples.ts";
import { moved } from "./turn.ts";
import { boxes, design, files, fresh, own, recall, state, unsaved, update } from "./store.ts";

/** ?live: the template is a file that `hemog preview` serves and saves. */
export const live = new URLSearchParams(location.search).has("live");
export const STARTS: Record<string, string> = { cover: "Big photo", article: "Half and half", poster: "Framed", words: "Only words", wall: "Photo wall", showcase: "Showcase", review: "Review" };

export const chosenNode = () => state.model.nodes[state.chosen];
export const movable = (node: Node) => node.tag !== "body" && node.tag !== "hemog-wall" && !isInline(node);

// --- The text, and its past

interface Step { text: string; chosen: number }
const past: Step[] = [];
const future: Step[] = [];
let last = { kind: "", at: 0 };

interface Change {
  /** Changes of the same kind in quick succession are undone together. */
  kind?: string;
  chosen?: number;
  /** Where the elements are now, until they are drawn. */
  places?: Place[];
}

export function change(text: string, { kind = "", chosen = state.chosen, places = state.places }: Change = {}) {
  if (text === state.model.text) return;
  const now = Date.now();
  if (!kind || kind !== last.kind || now - last.at > 1000) past.push({ text: state.model.text, chosen: state.chosen });
  last = { kind, at: now };
  future.length = 0;
  show(text, chosen, places);
}

function show(text: string, chosen: number, places: Place[]) {
  const model = parse(text);
  update({ model, chosen: model.nodes[chosen] ? chosen : 0, places, undo: past.length, redo: future.length });
  if (!live) sessionStorage.setItem("hemog-text", text);
  drawAll();
}

/** What is typed can make any element of the chosen number. */
export function type(text: string) {
  const { nodes } = parse(text);
  const same = nodes.length === state.model.nodes.length;
  change(text, { kind: "typing", chosen: nodes[state.chosen]?.tag === chosenNode().tag ? state.chosen : 0, places: same ? state.places : [] });
}

function travel(from: Step[], to: Step[]) {
  const step = from.pop();
  if (!step) return;
  to.push({ text: state.model.text, chosen: state.chosen });
  last = { kind: "", at: 0 };
  show(step.text, step.chosen, []);
}
export const undo = () => travel(past, future);
export const redo = () => travel(future, past);

// --- The chosen element

export function choose(chosen: number, { reveal = true } = {}) {
  update({ chosen, tab: "design", ...(reveal && { reveal: {} }) });
}

export function apply(pairs: Record<string, string | null>) {
  change(changed(state.model, chosenNode(), pairs), { kind: `${state.chosen} ${Object.keys(pairs)}` });
}

/** Takes a text in which an element has another number, and stays on that element. */
export function follow({ text, index }: Moved) {
  const inTree = document.activeElement?.closest("#tree");
  change(text, { chosen: index, places: [] });
  if (inTree) focusRow();
}

export const focusRow = () => document.querySelector<HTMLElement>(`#tree [data-node="${state.chosen}"]`)?.focus();

/** Swaps the chosen element with the one before (-1) or after (1) it. */
export function step(by: number) {
  const node = chosenNode();
  const beside = state.model.nodes.filter(({ parent }) => parent === node.parent);
  const target = beside[beside.indexOf(node) + by];
  if (node.parent && target) follow(move(state.model, node, target, by < 0 ? "before" : "after"));
}

/** Puts an element elsewhere in the list. One that is placed freely stays where it is seen, also in another box. */
export function reorder(node: Node, target: Node, where: Where) {
  const { model } = state;
  if (!canMove(node, target, where)) return;
  const put = move(model, node, target, where);
  const all = boxes();
  const frame = frameOf(model, { parent: where === "inside" ? target : target.parent });
  const [box, room] = [all.get(node), roomOf(model, { parent: where === "inside" ? target : target.parent }, all)];
  if (isFree(model, node) && frame !== frameOf(model, node) && box && room) {
    const now = parse(put.text);
    put.text = placeAt(now, now.nodes[put.index], box, room);
  }
  follow(put);
}

/** Adds a piece after the chosen element, or in it, and chooses it. */
export function insert(piece: Parameters<typeof add>[1]) {
  const { model, chosen } = state;
  const known = new Set(model.nodes.map(({ tag, classes }) => `${tag}.${classes}`));
  const text = add(model, piece, chosen ? model.nodes[chosen] : undefined);
  const added = parse(text).nodes.findIndex(({ tag, classes }) => !known.has(`${tag}.${classes}`));
  change(text, { chosen: Math.max(added, 0), places: [] });
}

/** Another one of the chosen element; a free one a little to the side, or it would hide the first. */
export function copy() {
  const { model } = state;
  const node = chosenNode();
  const twin = duplicate(model, node);
  if (twin.text === model.text) return;
  const all = boxes();
  const [box, frame] = [all.get(node), roomOf(model, node, all)];
  if (box && frame && isFree(model, node)) {
    const now = parse(twin.text);
    twin.text = nudge(now, now.nodes[twin.index], { x: 24, y: 24 }, box, frame);
  }
  follow(twin);
}

export function drop() {
  const { model } = state;
  const node = chosenNode();
  if (!node.parent) return;
  change(remove(model, node), { chosen: model.nodes.indexOf(node.parent), places: [] });
  focusRow();
}

/** Moves the chosen element by some pixels, out of the order if it was in it. */
export function shift(x: number, y: number) {
  const all = boxes();
  const node = chosenNode();
  const [box, frame] = [all.get(node), roomOf(state.model, node, all)];
  if (!box || !frame || !movable(node)) return;
  const free = parse(lift(state.model, node, all));
  change(nudge(free, free.nodes[state.chosen], { x, y }, box, frame), { kind: `shift ${state.chosen}`, places: carried(node, box, { ...box, x: box.x + x, y: box.y + y }) });
}

/** The places once an element has gone from one box to another, with what is in it. */
export function carried(node: Node, from: Box, to: Box & Pick<Place, "corners">, places = state.places) {
  const { nodes } = state.model;
  const by = { x: to.x - from.x, y: to.y - from.y };
  return places.map((place) => {
    const other = nodes[+place.mark];
    const corners = place.corners && moved(place.corners, by);
    if (other === node) return { ...place, corners, ...to };
    return within(other, node) ? { ...place, x: place.x + by.x, y: place.y + by.y, corners } : place;
  });
}

// --- Where to start from

async function fetchStart(name: string) {
  const response = await fetch(`../templates/${name}.html`).catch(() => null);
  return response?.ok ? tidy(await response.text()) : undefined;
}

export async function openStarts() {
  update({ choosing: true });
  for (const name of Object.keys(STARTS)) {
    const text = state.starts[name] ?? (await fetchStart(name));
    if (!text) continue;
    update({ starts: { ...state.starts, [name]: text } });
    drawOne(`start:${name}`);
  }
}

const titleOf = (text: string) => Math.max(0, parse(text).nodes.findIndex(({ tag }) => tag === "h1"));
export function startFrom(name: string) {
  const text = state.starts[name];
  update({ choosing: false });
  change(text, { chosen: titleOf(text), places: [] });
}

// --- The file

// as a text field has it, or a file with Windows line endings would never look saved
const tidy = (text: string) => text.replace(/\r\n?/g, "\n");

/** Saves the template, and beside it the brand and what the card is tried with. */
export async function save() {
  const { text } = state.model;
  if (!live) {
    const link = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([text], { type: "text/html" })), download: "card.html" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    return;
  }
  const put = async (path: string, body: BodyInit) => {
    const response = await fetch(path, { method: "PUT", body });
    if (!response.ok) throw new Error(path);
    return response.text();
  };
  try {
    if (!state.foreign) {
      for (const [name, ending] of fresh) {
        files[name] = await put(`/beside/${name}?ending=${ending}`, own[name] as Uint8Array<ArrayBuffer>);
        fresh.delete(name);
      }
      const json = design();
      if (json !== disk.json) await put("/file.json", (disk.json = json));
      state.kept = json;
    }
    await put("/file", text);
    disk.text = text;
    update({ stored: text, conflict: false, trouble: "" });
  } catch {
    update({ trouble: "couldn't be saved: is `hemog preview` still running?" });
  }
}

const disk = { text: "", json: "" }; // as they were last read or written
let opened = false;

/** Takes what is on the disk, in the place of what is here. */
export async function takeFile() {
  const { text, json } = disk;
  const read = json ? fromJson(json, SAMPLE) : { content: SAMPLE, files: {} };
  state.foreign = !read;
  if (read && (json || opened)) {
    for (const name of FILES) {
      delete own[name];
      delete files[name];
      const response = read.files[name] && (await fetch(`/beside/${name}`).catch(() => null));
      if (response && response.ok) own[name] = new Uint8Array(await response.arrayBuffer());
      else if (name === "photo") read.content.photo = "wide";
    }
    Object.assign(files, read.files);
    fresh.clear();
    state.content = read.content;
  }
  update({ stored: text, kept: design(), conflict: false });
  if (!opened) {
    opened = true;
    show(text, titleOf(text), []);
    if (!text.trim()) openStarts();
  } else if (text !== state.model.text) change(text, { chosen: titleOf(text), places: [] });
  else drawAll();
}
export const keepMine = () => update({ stored: disk.text, conflict: false });

async function load() {
  const [page, beside] = await Promise.all(["/file", "/file.json"].map((path) => fetch(path).catch(() => null)));
  // gone for a moment, or for good: what is here stays, and the next save brings it back
  if (!page?.ok) return update({ trouble: "The file can't be read." });
  const text = tidy(await page.text());
  const json = beside?.ok ? await beside.text() : "";
  update({ name: decodeURIComponent(page.headers.get("x-file-name") ?? ""), trouble: "" });
  if (opened && text === disk.text && json === disk.json) return;
  // changes here that aren't in the files are never thrown away
  const mine = opened && unsaved() && !(text === state.model.text && json === disk.json);
  Object.assign(disk, { text, json });
  if (mine) return update({ conflict: true });
  return takeFile();
}

export async function open() {
  if (!live) {
    recall();
    const text = sessionStorage.getItem("hemog-text") || (await fetchStart("cover")) || "<h1>{{title}}</h1>";
    return show(text, titleOf(text), []);
  }
  addEventListener("beforeunload", (event) => {
    if (unsaved()) event.preventDefault();
  });
  const events = new EventSource("/events");
  // also after a reconnection, so that a save made meanwhile isn't missed
  events.addEventListener("open", load);
  events.addEventListener("change", load);
}
