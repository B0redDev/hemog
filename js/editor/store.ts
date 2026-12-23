// What the editor is showing, and how it is told that something changed.
import type { Brand, Item, RenderOptions } from "../index.d.ts";
import { type Boxes, CARD, type Model, type Place, parse } from "./model.ts";
import { DATA, LOGO, samples } from "./samples.ts";

const LONG = "Everything we learned, broke, rebuilt and measured while moving ten years of photo-heavy social cards from a headless browser to a tiny engine that fits inside a worker, and why we would gladly do all of it again next year";

export interface Content { title: string; photo: "wide" | "tall" | "own"; background: string; text: string; accent: string }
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
  trouble: string;
  conflict: boolean;
}

export const state: State = {
  model: parse(""), chosen: 0, places: [], shown: "normal", cards: {}, error: "", broken: false, tab: "design",
  content: { title: "How we made our share images twice as fast", photo: "wide", background: "#0a0a0a", text: "#ece9e4", accent: "#dc1f3a" },
  code: Boolean(sessionStorage.getItem("hemog-code")), reveal: {}, starts: {}, choosing: false, undo: 0, redo: 0, name: "Your card", stored: "", trouble: "", conflict: false,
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
export const own: { photo?: Uint8Array; logo?: Uint8Array; font?: Uint8Array } = {};

function brand(): Brand {
  const { background, text, accent } = state.content;
  return { background, text, accent, logo: own.logo ?? LOGO, ...(own.font && { font: own.font }) };
}

/** Everything a template can show here. */
export function full() {
  const photo = { wide: sample.items[0].photo, tall: sample.portraitPhoto, own: own.photo }[state.content.photo];
  const items: Item[] = [{ ...sample.items[0], photo }, ...sample.items.slice(1)];
  return { title: state.content.title, items, data: { ...DATA, author: "Ada Lovelace", avatar: sample.avatar }, brand: brand() };
}

/** The cards that show whether a template holds up. */
export const CASES: Record<string, { label: string; options: () => RenderOptions }> = {
  normal: { label: "Yours", options: full },
  short: { label: "Short title", options: () => ({ ...full(), title: "Hello" }) },
  long: { label: "Very long title", options: () => ({ ...full(), title: LONG }) },
  photoless: { label: "No photo", options: () => ({ ...full(), items: [] }) },
  bare: { label: "Only a title", options: () => ({ title: state.content.title, items: [], data: {}, brand: { ...brand(), logo: undefined } }) },
};
