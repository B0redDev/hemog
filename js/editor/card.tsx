// The large card: what has the outline is what moves, and it goes where it is let go.
import { carried, change, choose, chosenNode, movable } from "./actions.ts";
import { drawAll, preview } from "./drawing.ts";
import { type Box, type Boxes, CARD, type Length, type Model, type Node, type Place, fit, lift, parse, placeAt, roomOf, takes, within } from "./model.ts";
import { type Axis, type Guides, snap, snapEdge } from "./snap.ts";
import { boxes, redraw, state } from "./store.ts";
import { type Axes, axesOf, covers, into, moved as shifted, pulled, seen } from "./turn.ts";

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
  start: Box & Partial<Place>;
  /** Which way the element is turned, and which way what it is in. */
  own: Axes;
  outer: Axes;
  frame: Box;
  others: Box[];
  box: Box & Pick<Place, "corners">;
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
function under(at: { x: number; y: number }) {
  const { nodes } = state.model;
  const found = state.places.filter((place) => covers(place, at)).map(({ mark }) => +mark);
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
  const [start, frame] = [all.get(node), roomOf(model, node, all)];
  if (!start || !frame) return;
  const index = model.nodes.indexOf(node);
  // what it lines up with: not what moves along, nor what is as large as the card
  const others = [...all].filter(([other, { width, height }]) => !within(other, node) && !within(node, other) && (width < CARD.width || height < CARD.height)).map(([, box]) => seen(box));
  let around = node.parent;
  while (around && !all.get(around)?.corners) around = around.parent;
  event.currentTarget.setPointerCapture(event.pointerId);
  drag = { pointer: event.pointerId, node, grip, from, places, boxes: all, start, own: axesOf(start), outer: axesOf(around ? all.get(around) : undefined), frame, others, box: start, guides: {}, text: model.text, again: index === state.chosen };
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
    // the sides of what is turned are not on the lines of the others
    pull(drag, into(drag.own, by), drag.start.corners ? 0 : reach, event.shiftKey);
    drag.box = pulled(drag.start, drag.box, drag.own, drag.outer);
    const sizes: Length[] = [...(/[ew]/.test(drag.grip) ? (["width"] as const) : []), ...(/[ns]/.test(drag.grip) || event.shiftKey ? (["height"] as const) : [])];
    drag.text = fit(drag.base, node, drag.box, drag.frame, sizes);
  } else {
    const start = seen(drag.start);
    const to = { ...start, x: start.x + by.x, y: start.y + by.y };
    const { box, guides } = reach ? snap(to, drag.others, reach) : { box: to, guides: {} };
    const inside = (value: number, size: number, room: number) => Math.round(Math.min(Math.max(value, Math.min(SEEN, size) - size), room - Math.min(SEEN, size)));
    const went = { x: inside(box.x, box.width, CARD.width) - start.x, y: inside(box.y, box.height, CARD.height) - start.y };
    const step = into(drag.outer, went);
    drag.box = { ...drag.start, x: Math.round(drag.start.x + step.x), y: Math.round(drag.start.y + step.y), corners: drag.start.corners && shifted(drag.start.corners, went) };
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

/** Where on an element a grip is, from 0 to 1. */
const placeOf = (grip: string) => ({ x: grip.includes("w") ? 0 : grip.includes("e") ? 1 : 0.5, y: grip.includes("n") ? 0 : grip.includes("s") ? 1 : 0.5 });

/** The outline of an element, also of one that is turned. */
function Shape({ box, kind = "", grips = [] }: { box: Box & Pick<Place, "corners">; kind?: string; grips?: string[] }) {
  if (!box.corners) return <i class={kind} style={at(box)}>{grips.map((grip) => <b data-grip={grip} />)}</i>;
  const points = box.corners.map(({ x, y }) => `${x},${y}`).join(" ");
  const [a, b, c, d] = box.corners;
  const between = (one: number, two: number, three: number, four: number, { x, y }: { x: number; y: number }) => (one * (1 - x) + two * x) * (1 - y) + (four * (1 - x) + three * x) * y;
  return (
    <>
      <svg class={kind} viewBox={`0 0 ${CARD.width} ${CARD.height}`}>
        <polygon class="edge" points={points} />
        <polygon points={points} />
      </svg>
      {grips.map((grip) => {
        const on = placeOf(grip);
        return <b class="loose" data-grip={grip} style={{ left: `${(between(a.x, b.x, c.x, d.x, on) / CARD.width) * 100}%`, top: `${(between(a.y, b.y, c.y, d.y, on) / CARD.height) * 100}%` }} />;
      })}
    </>
  );
}

function Outline() {
  const node = chosenNode();
  const grips = node.words ? ["w", "e"] : ["n", "s", "w", "e", "nw", "ne", "sw", "se"];
  if (drag?.base) {
    const { x, y } = drag.guides;
    return (
      <>
        <Shape kind="chosen" box={drag.box} />
        {x !== undefined && <i class="guide" style={at({ ...CARD, x: Math.min(x, CARD.width - 2), width: 2 })} />}
        {y !== undefined && <i class="guide" style={at({ ...CARD, y: Math.min(y, CARD.height - 2), height: 2 })} />}
      </>
    );
  }
  const of = (index: number): (Box & Partial<Place>)[] => (index ? state.places.filter(({ mark }) => +mark === index) : [CARD]);
  const own = of(state.chosen);
  const can = movable(node);
  return (
    <>
      {own.map((box) => <Shape box={box} kind={can ? "chosen" : ""} grips={can && own.length === 1 ? grips : []} />)}
      {near > 0 && near !== state.chosen && of(near).map((box) => <Shape box={box} kind="near" />)}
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
