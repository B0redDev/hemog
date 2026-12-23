// What the editor is showing, and how it is told that something changed.
import type { Brand, RenderOptions } from "../index.d.ts";
import { type Content, isNothing, namesOf, write } from "./data.ts";
import { type File, type Files, toJson } from "./design.ts";
import { type Boxes, CARD, type Model, type Place, parse } from "./model.ts";
import { DATA, ITEMS, LOGO, samples } from "./samples.ts";

const LONG = "Everything we learned, broke, rebuilt and measured while moving ten years of photo-heavy social cards from a headless browser to a tiny engine that fits inside a worker, and why we would gladly do all of it again next year";

/** What the cards show until something else is given. */
export const SAMPLE: Content = { title: "How we made our share images twice as fast", photo: "wide", background: "#0a0a0a", text: "#ece9e4", accent: "#dc1f3a", data: DATA, items: ITEMS };

interface State {
  model: Model;
  /** The element being changed, by its number in model.nodes. */
  chosen: number;
  /** Where the elements are on the large card. */
  places: Place[];
  /** The case on the large card. */
  shown: string;
  /** The pictures, by case, and by start as "start:name". */
  cards: Record<string, string>;
  ms?: number;
  /** What is wrong with the template, or with a photo. */
  error: string;
  broken: boolean;
  tab: "design" | "content";
  content: Content;
  code: boolean;
  /** Changes when the code should scroll to the chosen element. */
  reveal: object;
  starts: Record<string, string>;
  choosing: boolean;
  undo: number;
  redo: number;
  name: string;
  /** What the file holds. */
  stored: string;
  /** What the file beside it holds, as the editor writes it. */
  kept: string;
  trouble: string;
  /** The JSON file beside it isn't ours: it is left alone. */
  foreign: boolean;
  conflict: boolean;
  using: boolean;
}

export const state: State = {
  model: parse(""), chosen: 0, places: [], shown: "normal", cards: {}, error: "", broken: false, tab: "design",
  content: SAMPLE,
  code: Boolean(sessionStorage.getItem("hemog-code")), reveal: {}, starts: {}, choosing: false, undo: 0, redo: 0, name: "Your card", stored: "", kept: toJson(SAMPLE, {}, SAMPLE), trouble: "", foreign: false, conflict: false, using: false,
};

let show = () => {};
/** Has `draw` called after every change. */
export function watch(draw: () => void) {
  show = draw;
}
export const redraw = () => show();
export function update(changes: Partial<State>) {
  Object.assign(state, changes);
  show();
}

/** Where each element that is drawn once is. One in a list has no place of its own. */
export function boxes(): Boxes {
  const out: Boxes = new Map([[state.model.nodes[0], CARD]]);
  for (const [i, node] of state.model.nodes.entries()) {
    const found = state.places.filter(({ mark }) => +mark === i);
    if (found.length === 1) out.set(node, found[0]);
  }
  return out;
}

// --- What the cards are made of

const sample = await samples();
export const own: Partial<Record<File, Uint8Array>> = {};
/** How the design names those files, and the ending of those still to save. */
export const files: Files = {};
export const fresh = new Map<File, string>();
/** The images given to names, those of the items as "items.name". */
export const images: Record<string, Uint8Array> = {};

function brand(): Brand {
  const { background, text, accent } = state.content;
  return { background, text, accent, font: own.font, fontRegular: own.fontRegular, backdrop: own.backdrop, logo: own.logo ?? LOGO };
}

/** Everything a template can show here. */
export function full() {
  const { content, model } = state;
  const { wide, tall, own: mine } = { wide: sample.photos[0], tall: sample.tall, own: own.photo };
  const first = { wide, tall, own: mine }[content.photo];
  let { data, items } = content;
  for (const { name, each, kind, value } of namesOf(model.text, content)) {
    if (kind !== "image") continue;
    // the address of an image, as a site has it, is as good as the image here
    const image = images[each ? `items.${name}` : name] ?? (name === "avatar" || !isNothing(value) ? sample.avatar : undefined);
    if (each) items = items.map((item) => write(item, name, image));
    else data = write(data, name, image);
  }
  return { title: content.title, items: items.map((item, i) => ({ ...item, photo: i ? sample.photos[i % sample.photos.length] : first })), data, brand: brand() };
}

/** What the file beside the template would hold now. */
export const design = () => toJson(state.content, files, SAMPLE);
export const unsaved = () => state.model.text !== state.stored || (!state.foreign && (design() !== state.kept || fresh.size > 0));

// a page without a file still finds tomorrow what was tried today; pictures aren't kept
const place = "hemog-data";
export function remember() {
  const { photo, ...content } = state.content;
  localStorage.setItem(place, JSON.stringify(content));
}
export function recall() {
  try {
    const { photo } = state.content;
    state.content = { ...SAMPLE, ...JSON.parse(localStorage.getItem(place) ?? "{}"), photo };
  } catch {
    // written by something else: the samples do
  }
}

/** The cards that show whether a template holds up. */
export const CASES: Record<string, { label: string; options: () => RenderOptions }> = {
  normal: { label: "Yours", options: full },
  short: { label: "Short title", options: () => ({ ...full(), title: "Hello" }) },
  long: { label: "Very long title", options: () => ({ ...full(), title: LONG }) },
  photoless: { label: "No photo", options: () => ({ ...full(), items: [] }) },
  bare: { label: "Only a title", options: () => ({ title: state.content.title, items: [], data: {}, brand: { ...brand(), logo: undefined } }) },
};
