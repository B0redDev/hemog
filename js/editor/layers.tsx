// The elements in the order they are drawn, which is changed by dragging them.
import { change, choose, movable, reorder } from "./actions.ts";
import { type Node, PIECES, type Where, add, canMove, describe, parse, within } from "./model.ts";
import { redraw, state } from "./store.ts";

let row: { node: Node; y: number; moving: boolean; to?: { target: Node; where: Where } } | undefined;

type Press = PointerEvent & { currentTarget: HTMLElement };
const nodeOf = (element: Element | null) => {
  const button = element?.closest<HTMLElement>("#tree button");
  return button ? { button, node: state.model.nodes[Number(button.dataset.node)] } : undefined;
};

function press(event: Press) {
  const target = event.target as HTMLElement;
  const found = nodeOf(target);
  // a finger scrolls the list, unless it is on the dots
  if (event.button || !found || !movable(found.node) || (event.pointerType !== "mouse" && !target.closest(".grip"))) return;
  row = { node: found.node, y: event.clientY, moving: false };
}

function moved(event: Press) {
  if (!row) return;
  if (event.pointerType === "mouse" && !event.buttons) return end(false);
  if (!row.moving) {
    if (Math.abs(event.clientY - row.y) < 5) return;
    row.moving = true;
    // only now, or a click would be on the list and not on its row
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  row.to = undefined;
  const over = nodeOf(document.elementFromPoint(event.clientX, event.clientY));
  if (over) {
    const { top, height } = over.button.getBoundingClientRect();
    const part = (event.clientY - top) / height;
    const into = canMove(row.node, over.node, "inside");
    const where = over.node.tag === "body" || (into && part > 0.3 && part < 0.7) ? "inside" : part < 0.5 ? "before" : "after";
    if (canMove(row.node, over.node, where)) row.to = { target: over.node, where };
  }
  redraw();
}

function end(keep: boolean) {
  if (!row) return;
  const { node, to } = row;
  row = undefined;
  if (keep && to) reorder(node, to.target, to.where);
  else redraw();
}
export const giveUpRow = () => end(false);

function addPiece(event: Event & { currentTarget: HTMLSelectElement }) {
  const kind = event.currentTarget.value;
  event.currentTarget.value = "";
  const { model, chosen } = state;
  const known = new Set(model.nodes.map(({ tag, classes }) => `${tag}.${classes}`));
  const text = add(model, kind, chosen ? model.nodes[chosen] : undefined);
  const added = parse(text).nodes.findIndex(({ tag, classes }) => !known.has(`${tag}.${classes}`));
  change(text, { chosen: Math.max(added, 0), places: [] });
}

export function Layers() {
  const { model, chosen } = state;
  const { to } = row ?? {};
  // after an element is after all there is in it
  const mark = to && (to.where === "after" ? model.nodes.findLast((node) => within(node, to.target)) : to.target);
  return (
    <nav id="layers" aria-label="Elements">
      <h2>Elements</h2>
      <ul id="tree" class={row?.moving ? "sorting" : ""} onPointerDown={press} onPointerMove={moved} onPointerUp={() => end(true)} onPointerCancel={giveUpRow}>
        {model.nodes.map((node, i) => {
          const { label, detail } = describe(node);
          return (
            <li key={i}>
              <button
                type="button"
                data-node={i}
                data-drop={node === mark ? to!.where : undefined}
                class={row?.moving && row.node === node ? "moving" : ""}
                aria-pressed={i === chosen}
                style={{ paddingLeft: `${0.5 + node.depth * 0.75}rem`, "--in": `${0.5 + (to?.target.depth ?? 0) * 0.75}rem` }}
                onClick={() => choose(i)}
              >
                <em>{label}</em>
                <span>{detail}</span>
                {movable(node) && <i class="grip" />}
              </button>
            </li>
          );
        })}
      </ul>
      <p id="order" class="hint">Drag to change what is over what, or to put one into another.</p>
      <label class="hidden" for="add">Add an element</label>
      <select id="add" onChange={addPiece}>
        <option value="">+ Add…</option>
        {Object.entries(PIECES).map(([kind, { label }]) => <option value={kind}>{label}</option>)}
      </select>
    </nav>
  );
}
