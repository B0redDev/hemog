// For the command line: the cards that show whether a template holds up, as the editor has them, without a browser.
import type { Brand, RenderOptions } from "../index.d.ts";
import { withImages } from "./data.ts";
import { fromJson } from "./design.ts";
import { LOGO, LONG, SAMPLE } from "./samples.ts";

type Bytes = Uint8Array;
type Render = (template: string, options: RenderOptions) => Promise<{ jpeg: Bytes }>;

/** A sample photo, sky, sun and hills, whose colors and shapes follow `seed`. */
function scene(width: number, height: number, seed: number) {
  const hue = (210 + seed * 67) % 360;
  const rgb = (h: number, s: number, l: number) => `#${[0, 8, 4].map((n) => Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min((n + h / 30) % 12 - 3, 9 - ((n + h / 30) % 12), 1)))).toString(16).padStart(2, "0")).join("")}`;
  const [w, h] = [width, height];
  const sun = 0.2 + ((0.46 + seed * 0.29) % 1) * 0.6;
  const hills = [[0.56, 0.62, 0.14], [0.36, 0.73, -0.12], [0.19, 0.85, 0.09]].map(([light, level, swell]) => {
    const bend = swell * (seed % 2 ? -1 : 1);
    return `<path fill="${rgb((hue + 300) % 360, 0.24, light)}" d="M0 ${h * level}C${w * 0.3} ${h * (level - bend)} ${w * 0.65} ${h * (level + bend)} ${w} ${h * (level - bend / 3)}V${h}H0z"/>`;
  });
  return new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${rgb(hue, 0.43, 0.43)}"/><stop offset="1" stop-color="${rgb((hue + 180) % 360, 0.82, 0.79)}"/></linearGradient></defs><rect width="${w}" height="${h}" fill="url(#a)"/><circle cx="${w * sun}" cy="${h * 0.36}" r="${h * 0.14}" fill="#ffe6ad"/>${hills.join("")}</svg>`);
}
const AVATAR = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#4a6d8c"/><circle cx="600" cy="255" r="128" fill="#f2d3b8"/><circle cx="600" cy="690" r="255" fill="#f2d3b8"/></svg>';

export interface Case { name: string; options: RenderOptions }

/** The cases of a template, given the text of the JSON beside it, its brand, and the photo it is tried with. */
export async function casesOf(template: string, json: string, brand: Brand, photo: Bytes | undefined, render: Render): Promise<Case[]> {
  const saved = json ? fromJson(json, SAMPLE) : undefined;
  // photos have to be JPEGs, and the engine is what makes them
  const picture = async (svg: Bytes) => (await render('<img src="{{svg}}" style="width: 100%; height: 100%">', { data: { svg } })).jpeg;
  const [avatar, ...photos] = await Promise.all([picture(new TextEncoder().encode(AVATAR)), ...Array.from({ length: 6 }, (_, i) => picture(scene(1200, 630, i)))]);
  const { title, ...rest } = saved?.content ?? SAMPLE;
  const { data, items } = withImages(template, rest, () => undefined, avatar);
  const full = { title, data, items: items.map((item, i) => ({ ...item, photo: i ? photos[i % photos.length] : (photo ?? photos[0]) })), brand: { ...brand, logo: brand.logo || LOGO } };
  return [
    { name: "card", options: full },
    { name: "long title", options: { ...full, title: LONG } },
    { name: "no photo", options: { ...full, items: [] } },
    { name: "only a title", options: { title, brand: { ...brand, logo: undefined } } },
  ];
}

/** The template of a sheet that shows cards beside each other: the last one as small as a chat does. */
export const SHEET = `<style>
  body { background: #77746e }
  img { position: absolute; width: 594px; height: 312px }
  .b { left: 606px } .c { top: 318px } .d { top: 318px; left: 606px; width: 300px; height: 158px }
</style>
<img src="{{a}}"><img class="b" src="{{b}}"><img class="c" src="{{c}}"><img class="d" src="{{d}}">`;
