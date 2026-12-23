import { CARD, isFree, takes, valueOf, within } from "./model.js";

const MARGIN = 56; // of the starting templates
const GRID = 4;

/** How far to move so that one of `points` meets one of `targets`, and where; or onto the grid, when none is in reach. */
function pull(points, targets, reach) {
  let best;
  for (const point of points) {
    for (const at of targets) {
      const by = at - point;
      if (Math.abs(by) <= reach && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, at };
    }
  }
  return best ?? { by: Math.round(points[0] / GRID) * GRID - points[0] };
}

const stops = (room, others, at, size) => [0, MARGIN, room / 2, room - MARGIN, room, ...others.flatMap((box) => [box[at], box[at] + box[size] / 2, box[at] + box[size]])];

/** Moves a box onto the margins, the middle, the other boxes or the grid. `guides` are the lines it now touches. */
export function snap(box, others, reach) {
  const x = pull([box.x, box.x + box.width / 2, box.x + box.width], stops(CARD.width, others, "x", "width"), reach);
  const y = pull([box.y, box.y + box.height / 2, box.y + box.height], stops(CARD.height, others, "y", "height"), reach);
  return { box: { ...box, x: box.x + x.by, y: box.y + y.by }, guides: { x: x.at, y: y.at } };
}

/** The same for one edge of a box that is being resized. */
export const snapEdge = (axis, at, others, reach) => pull([at], axis === "x" ? stops(CARD.width, others, "x", "width") : stops(CARD.height, others, "y", "height"), reach);

/**
 * Where an element that is laid out in order goes when it is let go at a point of the card: next to or inside which
 * element, and the line that shows it. Nothing when it would stay where it is. `boxes` are where the nodes are drawn.
 */
export function dropAt(model, node, { x, y }, boxes) {
  const children = (parent) => model.nodes.filter((other) => other.parent === parent && boxes.has(other) && !isFree(model, other) && other.tag !== "hemog-wall");
  const over = (box) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;
  const into = model.nodes
    .filter((other) => boxes.has(other) && takes(other) && !within(other, node) && over(boxes.get(other)))
    // a shade over a photo is no place to put things
    .filter((other) => !isFree(model, other) || model.nodes.some(({ parent }) => parent === other))
    // a box goes next to the boxes beside it; to go into one, it is dragged in the list
    .filter((other) => !takes(node) || other === node.parent || !within(other, node.parent))
    .reduce((best, other) => (!best || other.depth >= best.depth ? other : best), undefined);
  if (!into) return;
  const all = children(into);
  const rest = all.filter((other) => other !== node);
  const across = valueOf(model, into, "display") === "flex" && valueOf(model, into, "flex-direction") !== "column";
  const [at, size, point] = across ? ["x", "width", x] : ["y", "height", y];
  const past = rest.findIndex((other) => point < boxes.get(other)[at] + boxes.get(other)[size] / 2);
  const index = past < 0 ? rest.length : past;
  if (into === node.parent && index === all.indexOf(node)) return;
  const outer = boxes.get(into);
  const [before, after] = [boxes.get(rest[index - 1]), boxes.get(rest[index])];
  const line = before && after ? (before[at] + before[size] + after[at]) / 2 : after ? after[at] - 4 : before ? before[at] + before[size] + 4 : outer[at] + outer[size] / 2;
  return {
    ...(rest[index] ? { target: rest[index], where: "before" } : rest.length ? { target: rest.at(-1), where: "after" } : { target: into, where: "inside" }),
    line: across ? { x: line - 2, y: outer.y, width: 4, height: outer.height } : { x: outer.x, y: line - 2, width: outer.width, height: 4 },
  };
}
