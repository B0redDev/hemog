import { decode, engine } from "./core.js";
import wasm from "./dist/engine.js";

export { RenderError } from "./core.js";
export const wall = engine(() => WebAssembly.compile(decode(wasm)));
