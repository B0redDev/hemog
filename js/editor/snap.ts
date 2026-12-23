import { type Box, CARD, type Length } from "./model.ts";

export type Axis = "x" | "y";
/** The lines that a box touches. */
export type Guides = Partial<Record<Axis, number>>;

const MARGIN = 56; // of the starting templates
const GRID = 4;

/** How far to move so that one of `points` meets one of `targets`, and where; or onto the grid, when none is in reach. */
function pull(points: number[], targets: number[], reach: number): { by: number; at?: number } {
  let best: { by: number; at: number } | undefined;
  for (const point of points) {
    for (const at of targets) {
      const by = at - point;
      if (Math.abs(by) <= reach && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, at };
    }
  }
  return best ?? { by: Math.round(points[0] / GRID) * GRID - points[0] };
}

const stops = (room: number, others: Box[], at: Axis, size: Length) => [0, MARGIN, room / 2, room - MARGIN, room, ...others.flatMap((box) => [box[at], box[at] + box[size] / 2, box[at] + box[size]])];

/** Moves a box onto the margins, the middle, the other boxes or the grid. `guides` are the lines it now touches. */
export function snap(box: Box, others: Box[], reach: number): { box: Box; guides: Guides } {
  const x = pull([box.x, box.x + box.width / 2, box.x + box.width], stops(CARD.width, others, "x", "width"), reach);
  const y = pull([box.y, box.y + box.height / 2, box.y + box.height], stops(CARD.height, others, "y", "height"), reach);
  return { box: { ...box, x: box.x + x.by, y: box.y + y.by }, guides: { x: x.at, y: y.at } };
}

/** The same for one edge of a box that is being resized. */
export const snapEdge = (axis: Axis, at: number, others: Box[], reach: number) => pull([at], axis === "x" ? stops(CARD.width, others, "x", "width") : stops(CARD.height, others, "y", "height"), reach);
