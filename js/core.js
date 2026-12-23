import font from "./dist/font.js";

const OUTPUT = 4 << 20; // no 1200×630 JPEG comes close
const EMPTY = new Uint8Array();
const encoder = new TextEncoder();

export class RenderError extends Error {
  name = "RenderError";
}

export const decode = (base64) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

const bytes = (data) => (data ? (data instanceof Uint8Array ? data : new Uint8Array(data)) : EMPTY);

let fallback;

/** The engine's input: length-prefixed parts, described in engine/card.blood. */
export function frame(title, items, { shape = "portrait", brand = {}, quality = 85 } = {}) {
  const { font: own, logo, backdrop, ...colors } = brand;
  const labels = items.map(({ title = "", badge = "" }) => ({ title: String(title), badge: String(badge) }));
  const card = encoder.encode(JSON.stringify({ title: String(title), shape, quality, ...colors, items: labels }));
  fallback ??= decode(font);
  const parts = [card, bytes(own), fallback, bytes(logo), bytes(backdrop), ...items.map(({ photo }) => bytes(photo))];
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

/** `wall` on a compiled engine, which `load` resolves to on first use. */
export function engine(load) {
  let module;
  return async function wall(title, items, options) {
    if (options?.shape && !["portrait", "landscape"].includes(options.shape)) {
      throw new TypeError(`unknown shape: ${options.shape}`);
    }
    const input = frame(title, [...items], options);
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
      result = Number(exports.hemog_render(from, input.length, output, OUTPUT));
    } catch (error) {
      if (error instanceof WebAssembly.RuntimeError) throw new RenderError("the engine crashed", { cause: error });
      throw error;
    }
    const status = result % 4;
    const data = new Uint8Array(exports.memory.buffer).slice(output, output + (result - status) / 4);
    if (status === 2) throw new RenderError(new TextDecoder().decode(data));
    return { jpeg: data, complete: status === 0 };
  };
}
