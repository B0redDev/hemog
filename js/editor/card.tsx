// The large card: what has the outline is what moves, and it goes where it is let go.
import { carried, change, choose, chosenNode, movable } from "./actions.ts";
import { drawAll, preview } from "./drawing.ts";
import { type Box, type Boxes, CARD, type Length, type Model, type Node, type Place, fit, frameOf, lift, parse, placeAt, takes, within } from "./model.ts";
import { type Axis, type Guides, snap, snapEdge } from "./snap.ts";
import { boxes, redraw, state } from "./store.ts";

const NEAR = 8; // pixels of the screen in which something pulls
const SEEN = 24; // of the card: what always stays in sight of what is moved

interface Drag {
  pointer: number;
  node: Node;
  /** The sides being pulled, such as "se"; none when the whole element moves. */
  grip: string;
  from: { x: number; y: number };
  places: Place[];
  boxes: Boxes;
  start: Box;
  frame: Box;
  others: Box[];
  box: Box;
  guides: Guides;
  /** The template with the element out of the order, from the first movement on. */
  base?: Model;
  text: string;
  /** Whether it was already chosen when it was pressed. */
  again: boolean;
}
let drag: Drag | undefined;
let near = 0; // what the mouse is on
let clicked = { x: -99, y: -99 };

type Press = PointerEvent & { currentTarget: HTMLElement };

/** A point of the screen in pixels of the card, and how many of those a pixel of the screen is. */
function onCard({ clientX, clientY, currentTarget }: Press) {
  const { left, top, width } = currentTarget.getBoundingClientRect();
  const scale = CARD.width / width;
  return { x: (clientX - left) * scale, y: (clientY - top) * scale, scale };
}

/** The elements under a point, the topmost first; a shade over a photo comes after it, and the card itself last. */
function under({ x, y }: { x: number; y: number }) {
  const { nodes } = state.model;
  const found = state.places.filter((box) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height).map(({ mark }) => +mark);
  const all = [...new Set(found.reverse())];
  const bare = (i: number) => takes(nodes[i]) && !nodes.some(({ parent }) => parent === nodes[i]);
  return [...all.filter((i) => !bare(i)), ...all.filter(bare), 0];
}

/** What a press takes hold of: the chosen element when it is there, or else the topmost. */
function held(found: number[]) {
  const all = boxes();
  let node: Node | null = state.model.nodes[state.chosen && found.includes(state.chosen) ? state.chosen : found[0]];
  // one in a list is drawn many times: what moves is the box they are in
  while (node && movable(node) && !all.has(node)) node = node.parent;
  return node && movable(node) ? node : undefined;
}

function press(event: Press) {
  if (event.button || !event.isPrimary) return;
  // one that never heard it was let go
  if (drag) end(false);
  const target = event.target as HTMLElement;
  // a finger scrolls the page, unless it is on what is chosen
  if (event.pointerType !== "mouse" && !target.closest(".chosen")) return;
  event.currentTarget.focus({ preventScroll: true });
  const from = onCard(event);
  const grip = target.dataset.grip ?? "";
  const node = grip ? chosenNode() : held(under(from));
  if (!node) return;
  const { model, places } = state;
  const all = boxes();
  const [start, frame] = [all.get(node), all.get(frameOf(model, node))];
  if (!start || !frame) return;
  const index = model.nodes.indexOf(node);
  // what it lines up with: not what moves along, nor what is as large as the card
  const others = [...all].filter(([other, { width, height }]) => !within(other, node) && !within(node, other) && (width < CARD.width || height < CARD.height)).map(([, box]) => box);
  event.currentTarget.setPointerCapture(event.pointerId);
  drag = { pointer: event.pointerId, node, grip, from, places, boxes: all, start, frame, others, box: start, guides: {}, text: model.text, again: index === state.chosen };
  if (index !== state.chosen) choose(index);
}

function moved(event: Press) {
  const at = onCard(event);
  if (!drag) {
    const over = event.pointerType === "mouse" ? under(at)[0] : 0;
    if (over !== near) {
      near = over;
      redraw();
    }
    return;
  }
  if (event.pointerId !== drag.pointer) return;
  if (event.pointerType === "mouse" && !event.buttons) return end(true);
  const by = { x: at.x - drag.from.x, y: at.y - drag.from.y };
  if (!drag.base && Math.hypot(by.x, by.y) < 3 * at.scale) return;
  drag.base ??= parse(lift(state.model, drag.node, drag.boxes));
  const node = drag.base.nodes[state.model.nodes.indexOf(drag.node)];
  // Alt lets it go anywhere
  const reach = event.altKey ? 0 : NEAR * at.scale;
  if (drag.grip) {
    pull(drag, by, reach, event.shiftKey);
    const sizes: Length[] = [...(/[ew]/.test(drag.grip) ? (["width"] as const) : []), ...(/[ns]/.test(drag.grip) || event.shiftKey ? (["height"] as const) : [])];
    drag.text = fit(drag.base, node, drag.box, drag.frame, sizes);
  } else {
    const to = { ...drag.start, x: drag.start.x + by.x, y: drag.start.y + by.y };
    const { box, guides } = reach ? snap(to, drag.others, reach) : { box: to, guides: {} };
    const inside = (value: number, size: number, room: number) => Math.round(Math.min(Math.max(value, Math.min(SEEN, size) - size), room - Math.min(SEEN, size)));
    drag.box = { ...box, x: inside(box.x, box.width, CARD.width), y: inside(box.y, box.height, CARD.height) };
    drag.guides = guides;
    drag.text = placeAt(drag.base, node, drag.box, drag.frame);
  }
  preview(drag.text);
  redraw();
}

/** Moves the sides being pulled, and leaves the others where they are. */
function pull(drag: Drag, by: { x: number; y: number }, reach: number, same: boolean) {
  const { start, grip, others } = drag;
  const box = { ...start };
  drag.guides = {};
  for (const [axis, length, before, after] of [["x", "width", "w", "e"], ["y", "height", "n", "s"]] as [Axis, Length, string, string][]) {
    const back = grip.includes(before);
    if (!back && !grip.includes(after)) continue;
    const edge = start[axis] + (back ? 0 : start[length]) + by[axis];
    const { by: more, at } = reach ? snapEdge(axis, edge, others, reach) : { by: 0, at: undefined };
    drag.guides[axis] = at;
    box[length] = Math.max(8, Math.round(start[length] + (back ? -1 : 1) * (by[axis] + more)));
    if (back) box[axis] = start[axis] + start[length] - box[length];
  }
  if (same) {
    if (/[ew]/.test(grip)) box.height = Math.max(8, Math.round((box.width * start.height) / start.width));
    else box.width = Math.max(8, Math.round((box.height * start.width) / start.height));
    if (grip.includes("n")) box.y = start.y + start.height - box.height;
    drag.guides.y = undefined;
  }
  drag.box = box;
}

/** Ends a drag, and keeps what it did or not. */
function end(keep: boolean) {
  if (!drag) return;
  const { base, text, node, start, box, places } = drag;
  drag = undefined;
  if (!base) return;
  if (keep && text !== state.model.text) return change(text, { places: carried(node, start, box, places) });
  state.places = places;
  drawAll();
  redraw();
}
export const giveUp = () => end(false);
export const dragging = () => Boolean(drag?.base);

function released(event: Press) {
  if (!event.isPrimary || event.button) return;
  if (drag?.grip) return end(true);
  const { base, again } = drag ?? { again: true };
  const pressed = Boolean(drag);
  end(true);
  if (base || (pressed && !again)) return void (clicked = { x: event.clientX, y: event.clientY });
  // a click on what was chosen: the topmost, or what is under it when it is the second in a row
  const found = under(onCard(event));
  const second = Math.hypot(event.clientX - clicked.x, event.clientY - clicked.y) < 6;
  clicked = { x: event.clientX, y: event.clientY };
  choose(second ? found[(found.indexOf(state.chosen) + 1) % found.length] : found[0]);
}

const at = ({ x, y, width, height }: Box) => ({ left: `${(x / CARD.width) * 100}%`, top: `${(y / CARD.height) * 100}%`, width: `${(width / CARD.width) * 100}%`, height: `${(height / CARD.height) * 100}%` });

function Outline() {
  const node = chosenNode();
  const grips = node.words ? ["w", "e"] : ["n", "s", "w", "e", "nw", "ne", "sw", "se"];
  if (drag?.base) {
    const { x, y } = drag.guides;
    return (
      <>
        <i class="chosen" style={at(drag.box)} />
        {x !== undefined && <i class="guide" style={at({ ...CARD, x: Math.min(x, CARD.width - 2), width: 2 })} />}
        {y !== undefined && <i class="guide" style={at({ ...CARD, y: Math.min(y, CARD.height - 2), height: 2 })} />}
      </>
    );
  }
  const of = (index: number): Box[] => (index ? state.places.filter(({ mark }) => +mark === index) : [CARD]);
  const own = of(state.chosen);
  const can = movable(node);
  return (
    <>
      {own.map((box) => (
        <i class={can ? "chosen" : ""} style={at(box)}>
          {can && own.length === 1 && grips.map((grip) => <b data-grip={grip} />)}
        </i>
      ))}
      {near > 0 && near !== state.chosen && of(near).map((box) => <i class="near" style={at(box)} />)}
    </>
  );
}

export function Card() {
  const src = state.cards[state.shown];
  return (
    <div id="frame">
      <img id="card" alt="The card drawn from the template" src={src} />
      <div
        id="over"
        tabIndex={-1}
        aria-hidden="true"
        onPointerDown={press}
        onPointerMove={moved}
        onPointerUp={released}
        onPointerCancel={giveUp}
        onLostPointerCapture={giveUp}
        onPointerLeave={() => {
          near = 0;
          redraw();
        }}
      >
        <Outline />
      </div>
    </div>
  );
}
