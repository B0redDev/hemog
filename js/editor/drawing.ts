// The queue of the cards to draw, one at a time in a worker.
import { marked, parse } from "./model.ts";
import { CASES, full, state, update } from "./store.ts";
import type { Answer, Drawn, Job } from "./worker.ts";

const due = new Set<string>(); // the cases, and the starts as "start:name"
let moving: string | undefined; // the text while something is being dragged
let job: { name: string; text: string } | undefined;
let worker: Worker | undefined;
let ready = false;
let deadline: ReturnType<typeof setTimeout>;

const latest = () => moving ?? state.model.text;

export function drawAll() {
  moving = undefined;
  for (const name of Object.keys(CASES)) due.add(name);
  next();
}

/** Draws the large card alone, from a text that isn't kept yet. */
export function preview(text: string) {
  moving = text;
  due.clear();
  due.add(state.shown);
  next();
}

export function drawOne(name: string) {
  due.add(name);
  next();
}

/** The large card goes first. What changes meanwhile is drawn once, from the latest text. */
function next() {
  if (job || !due.size) return;
  const name = due.has(state.shown) ? state.shown : [...due][0];
  due.delete(name);
  const start = name.startsWith("start:");
  const text = start ? state.starts[name.slice(6)] : latest();
  job = { name, text };
  worker ??= spawn();
  const large = name === state.shown;
  const order: Job = { template: text, marked: large ? marked(text === state.model.text ? state.model : parse(text)) : undefined, options: start ? full() : CASES[name].options() };
  worker.postMessage(order);
  if (ready) startClock();
}

function spawn() {
  ready = false;
  const made = new Worker(new URL("./editor-worker.js", import.meta.url), { type: "module" });
  made.addEventListener("message", ({ data }: MessageEvent<Answer>) => {
    if (!("ready" in data)) return finish(data);
    ready = true;
    if (job) startClock();
  });
  made.addEventListener("error", () => stop("The engine couldn't run. Change something to try again."));
  return made;
}

function startClock() {
  clearTimeout(deadline);
  deadline = setTimeout(stop, 5000, "Drawing took over 5 seconds, so it was stopped. Change the template to try again.");
}

function stop(error: string) {
  worker?.terminate();
  worker = undefined;
  finish({ error });
}

async function finish(drawn: Drawn | { error: string }) {
  clearTimeout(deadline);
  const { name, text } = job!;
  const large = name === state.shown;
  if ("error" in drawn) {
    if (large) {
      // what is wrong with this one is wrong with them all
      for (const other of Object.keys(CASES)) if (other !== name) due.delete(other);
      update({ error: drawn.error, broken: true });
    }
  } else {
    const url = URL.createObjectURL(new Blob([drawn.jpeg], { type: "image/jpeg" }));
    // decoded before the swap, so that the card doesn't flash
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {});
    const old = state.cards[name];
    update({
      cards: { ...state.cards, [name]: url },
      ...(large && { ms: drawn.ms, broken: false, error: drawn.complete ? drawn.warnings.filter((warning) => !warning.startsWith("{{")).join(". ") : "A photo couldn't be read, so the card is drawn without it." }),
      // those of an older text would put the outline back where it was
      ...(large && name === state.shown && text === latest() && drawn.places && { places: drawn.places }),
    });
    if (old) URL.revokeObjectURL(old);
  }
  job = undefined;
  next();
}
