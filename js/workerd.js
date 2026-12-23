// Workers refuse to compile WebAssembly at runtime: Wrangler compiles this import when it deploys
import module from "./dist/hemog.wasm";
import { engine } from "./core.js";

export { RenderError } from "./core.js";
export const { wall, render } = engine(() => module);
