import { engine } from "../core.js";

// compiled from its bytes, because not every server gives .wasm files their type
const compiled = (async () => {
  const response = await fetch(new URL("../dist/hemog.wasm", import.meta.url));
  if (!response.ok) throw new Error(`the engine didn't load: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
})();
const { render } = engine(() => compiled);

// the page counts a drawing's time from here, so a slow download isn't taken for a slow drawing
const ready = () => self.postMessage({ ready: true });
compiled.then(ready, ready);

self.onmessage = async ({ data: { id, template, options } }) => {
  try {
    await compiled;
    const from = performance.now();
    const { jpeg, complete } = await render(template, options);
    self.postMessage({ id, jpeg, complete, ms: performance.now() - from }, [jpeg.buffer]);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
