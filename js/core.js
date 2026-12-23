import font from "./dist/font.js";
import fontRegular from "./dist/font-regular.js";

const OUTPUT = 4 << 20; // no 1200×630 JPEG comes close
const EMPTY = new Uint8Array();
const encoder = new TextEncoder();

export class RenderError extends Error {
  name = "RenderError";
}

export const decode = (base64) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

const bytes = (data) => (data ? (data instanceof Uint8Array ? data : new Uint8Array(data)) : EMPTY);

let fallback, fallbackRegular;

const isBytes = (value) => value instanceof Uint8Array || value instanceof ArrayBuffer;

/** The engine's input: length-prefixed parts, described in engine/card.blood. */
export function frame(title, items, { shape = "portrait", brand = {}, quality = 85, template, data = {}, review } = {}) {
  const { font: own, fontRegular: ownRegular, logo, backdrop, ...colors } = brand;
  // the bytes in a template's data travel as parts after the photos, which the data points to
  const extra = [];
  const values = (from) => Object.fromEntries(Object.entries(from).map(([key, value]) => [key, isBytes(value) ? `image:${extra.push(value) - 1}` : value]));
  // of an item, only what the template names: the rest may be large, private or not even JSON
  const named = ({ photo, ...item }) => (template === undefined ? {} : values(Object.fromEntries(Object.entries(item).filter(([key]) => template.includes(key)))));
  const labels = items.map((item) => ({ ...named(item), title: String(item.title ?? ""), badge: String(item.badge ?? "") }));
  const drawn = template === undefined ? { shape } : { template, data: values(data), ...(review && { review }) };
  const card = encoder.encode(JSON.stringify({ title: String(title), ...drawn, quality, ...colors, items: labels }));
  fallback ??= decode(font);
  // only a template has regular text: a wall's frame stays as it was
  const regular = template === undefined ? [] : [bytes(ownRegular), (fallbackRegular ??= decode(fontRegular))];
  const parts = [card, bytes(own), fallback, bytes(logo), bytes(backdrop), ...regular, ...items.map(({ photo }) => bytes(photo)), ...extra.map(bytes)];
  for (const [i, { photo }] of items.entries()) if (photo != null) bytesOnly(photo, `the photo of item ${i}`);
  const input = new Uint8Array(parts.reduce((size, part) => size + 4 + part.length, 0));
  const view = new DataView(input.buffer);
  let at = 0;
  for (const part of parts) {
    view.setUint32(at, part.length, true);
    input.set(part, at + 4);
    at += 4 + part.length;
  }
  return input;
}

const COLORS = ["background", "text", "accent"];
const FILES = ["font", "fontRegular", "logo", "backdrop"];

/** Refuses what would otherwise be left out of the card without a word. */
function check(options = {}, known) {
  for (const name of Object.keys(options)) {
    if (known.includes(name) || options[name] === undefined) continue;
    throw new TypeError(`unknown option: ${name}${[...COLORS, ...FILES].includes(name) ? `, which goes in brand: { brand: { ${name} } }` : ""}`);
  }
  for (const [name, value] of Object.entries(options.brand ?? {})) {
    if (value == null || value === "") continue;
    if (FILES.includes(name)) bytesOnly(value, `brand.${name}`);
    else if (!COLORS.includes(name)) throw new TypeError(`unknown option: brand.${name}`);
  }
}

function bytesOnly(value, what) {
  if (!isBytes(value)) throw new TypeError(`${what} should be the bytes of a file, not ${typeof value === "string" ? "a string: read the file first" : `a ${typeof value}`}`);
}

/** `wall` and `render` on a compiled engine, which `load` resolves to on first use. */
export function engine(load) {
  let module;
  async function run(name, input) {
    module ??= load();
    // an instance per card: a photo that crashes the engine can't harm the next card, and its memory is freed
    const { exports } = await WebAssembly.instantiate(await module);
    let result, output;
    try {
      exports.__wasm_call_ctors?.();
      const from = exports.blood_alloc(input.length, 16) >>> 0;
      output = exports.blood_alloc(OUTPUT, 16) >>> 0;
      if (!from || !output) throw new RenderError("the photos don't fit in memory");
      new Uint8Array(exports.memory.buffer).set(input, from);
      result = Number(exports[name](from, input.length, output, OUTPUT));
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) throw new RenderError("the engine crashed", { cause: error });
      throw error;
    }
    const status = result % 4;
    const data = new Uint8Array(exports.memory.buffer).slice(output, output + (result - status) / 4);
    if (status === 2) throw new RenderError(new TextDecoder().decode(data));
    return { data, complete: status === 0 };
  }
  async function draw(input) {
    const { data, complete } = await run("hemog_render", input);
    // after the JPEG, what it could not show, and how long that is
    const end = data.length - 4;
    const notes = new DataView(data.buffer).getUint32(end, true);
    const warnings = new TextDecoder().decode(data.subarray(end - notes, end)).split("\n").filter(Boolean);
    return { jpeg: data.slice(0, end - notes), complete, warnings };
  }
  return {
    async wall(title, items, options) {
      check(options, ["shape", "brand", "quality"]);
      if (options?.shape && !["portrait", "landscape"].includes(options.shape)) {
        throw new TypeError(`unknown shape: ${options.shape}`);
      }
      return draw(frame(title, [...items], options));
    },
    /** With `review`, the warnings also say what is wrong with the design: that is for whoever is making it. */
    async render(template, options = {}, review = false) {
      check(options, ["title", "items", "data", "brand", "quality"]);
      const { title = "", items = [], data, brand, quality } = options;
      if (typeof template !== "string" || !template) throw new TypeError("the template must be the HTML text, not empty");
      return draw(frame(title, [...items], { template, data, brand, quality, review }));
    },
    /** Where the elements with a `data-at` are drawn, for an editor: `size` is that of their text, once it fits, and
     * `corners` where those of a turned one are seen, clockwise from its top left. */
    async boxes(template, { title = "", items = [], data, brand } = {}) {
      const { data: lines } = await run("hemog_boxes", frame(title, [...items], { template, data, brand }));
      return new TextDecoder().decode(lines).split("\n").filter(Boolean).map((line) => {
        const [mark, ...numbers] = line.split(" ");
        const [x, y, width, height, size, ...ends] = numbers.map(Number);
        const corners = [0, 2, 4, 6].map((i) => ({ x: ends[i], y: ends[i + 1] }));
        return { mark, x, y, width, height, size, ...(ends.length && { corners }) };
      });
    },
  };
}
