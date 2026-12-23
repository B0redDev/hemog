// Elements turned with `transform`: the engine says where their corners are seen, and the mouse moves on the screen,
// while their sizes and places are written as if they lay flat.
import type { Box, Place } from "./model.ts";

export interface Point { x: number; y: number }
/** Where a step of one pixel across an element, and one down it, goes on the card. */
export interface Axes { across: Point; down: Point }

const FLAT: Axes = { across: { x: 1, y: 0 }, down: { x: 0, y: 1 } };
type Seen = Box & Pick<Place, "corners">;

/** The box around what is seen of an element. */
export function seen({ corners, ...box }: Seen): Box {
  if (!corners) return box;
  const [xs, ys] = [corners.map(({ x }) => x), corners.map(({ y }) => y)];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** Whether a point is on an element. */
export function covers({ corners, x, y, width, height }: Seen, at: Point) {
  if (!corners) return at.x >= x && at.x < x + width && at.y >= y && at.y < y + height;
  // on the same side of all four edges
  const sides = corners.map((from, i) => {
    const to = corners[(i + 1) % 4];
    return (to.x - from.x) * (at.y - from.y) - (to.y - from.y) * (at.x - from.x) > 0;
  });
  return sides.every((side) => side === sides[0]);
}

/** With perspective a step isn't as long everywhere: this is the mean of it. */
export function axesOf(place?: Seen): Axes {
  if (!place?.corners) return FLAT;
  const [a, b, c, d] = place.corners;
  const mean = (one: Point, two: Point, three: Point, four: Point, size: number) => ({ x: (two.x - one.x + three.x - four.x) / 2 / size, y: (two.y - one.y + three.y - four.y) / 2 / size });
  return { across: mean(a, b, c, d, place.width || 1), down: mean(a, d, c, b, place.height || 1) };
}

/** A step on an element, as it is seen on the card. */
export const onto = ({ across, down }: Axes, { x, y }: Point): Point => ({ x: across.x * x + down.x * y, y: across.y * x + down.y * y });

/** A step on the card, as one on the element. */
export function into({ across, down }: Axes, { x, y }: Point): Point {
  const area = across.x * down.y - down.x * across.y;
  return { x: (x * down.y - y * down.x) / area, y: (y * across.x - x * across.y) / area };
}

export const moved = (corners: Point[], by: Point) => corners.map(({ x, y }) => ({ x: x + by.x, y: y + by.y }));

/**
 * What an element that is pulled by a side becomes. It turns around its middle, which moves: the box is where it has to
 * be written for the other side to stay where it is seen.
 */
export function pulled(start: Seen, box: Box, own: Axes, outer: Axes): Seen {
  const { corners } = start;
  if (!corners) return box;
  const step = onto(own, { x: box.x - start.x + (box.width - start.width) / 2, y: box.y - start.y + (box.height - start.height) / 2 });
  const by = into(outer, step);
  const middle = { x: corners.reduce((sum, { x }) => sum + x, 0) / 4 + step.x, y: corners.reduce((sum, { y }) => sum + y, 0) / 4 + step.y };
  const [w, h] = [box.width / 2, box.height / 2];
  return {
    ...box,
    x: Math.round(start.x + (start.width - box.width) / 2 + by.x),
    y: Math.round(start.y + (start.height - box.height) / 2 + by.y),
    corners: [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => {
      const from = onto(own, { x, y });
      return { x: middle.x + from.x, y: middle.y + from.y };
    }),
  };
}
