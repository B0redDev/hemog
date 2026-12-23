import { engine } from "../core.js";

// compiled from its bytes, because not every server gives .wasm files their type
const compiled = (async () => {
  const response = await fetch(new URL("../dist/hemog.wasm", import.meta.url));
  if (!response.ok) throw new Error(`the engine didn't load: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
})();
const { boxes, render } = engine(() => compiled);

// the page counts a drawing's time from here, so a slow download isn't taken for a slow drawing
const ready = () => self.postMessage({ ready: true });
compiled.then(ready, ready);

/** Draws a card; `marked`, the same template with a number on each element, also says where they are. */
self.onmessage = async ({ data: { template, marked, options } }) => {
  try {
    await compiled;
    const from = performance.now();
    const { jpeg, complete } = await render(template, options);
    const ms = performance.now() - from;
    self.postMessage({ jpeg, complete, ms, places: marked && (await boxes(marked, options)) }, [jpeg.buffer]);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
