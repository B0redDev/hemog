import { render } from "preact";
import { copy, drop, open, redo, save, shift, step, undo } from "./actions.ts";
import { App } from "./app.tsx";
import { dragging, giveUp } from "./card.tsx";
import { giveUpRow } from "./layers.tsx";
import { redraw, state, watch } from "./store.ts";

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    giveUp();
    giveUpRow();
    return;
  }
  const on = document.activeElement;
  const key = event.key.toLowerCase();
  const control = event.ctrlKey || event.metaKey;
  if (control && !event.altKey && key === "s") {
    event.preventDefault();
    return save();
  }
  if (dragging() || document.querySelector("dialog[open]")) return;
  // what is typed in the content has the browser's own undo
  if (control && !event.altKey && ["z", "y"].includes(key) && !on?.closest("#content")) {
    event.preventDefault();
    // what is being typed gives way to what was there
    on?.closest("#design") && (on as HTMLElement).blur();
    return key === "y" || event.shiftKey ? redo() : undo();
  }
  // the rest is for the card and the list
  if (!state.chosen || (on && on !== document.body && !on.closest("#tree, #over"))) return;
  const arrow = ARROWS[event.key];
  if (control && !event.altKey && key === "d") copy();
  else if (control) return;
  else if (event.key === "Delete" || event.key === "Backspace") drop();
  else if (!arrow) return;
  else if (event.altKey) step(arrow[0] || arrow[1]);
  else shift(arrow[0] * (event.shiftKey ? 10 : 1), arrow[1] * (event.shiftKey ? 10 : 1));
  event.preventDefault();
});
const guide = document.querySelector<HTMLDialogElement>("#guide")!;
guide.addEventListener("click", (event) => event.target === guide && guide.close());

const root = document.getElementById("app")!;
watch(() => render(<App />, root));
redraw();
open();
