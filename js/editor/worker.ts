import { engine } from "../core.js";
import type { Card, RenderOptions } from "../index.d.ts";
import type { Place } from "./model.ts";

/** What to draw. `marked` is the same template with a number on each element, to be told where they are too. */
export interface Job { template: string; marked?: string; options: RenderOptions }
export interface Drawn { jpeg: Uint8Array<ArrayBuffer>; complete: boolean; warnings: string[]; ms: number; places?: Place[] }
export type Answer = { ready: true } | { error: string } | Drawn;

const answer = (message: Answer, moved: Transferable[] = []) => postMessage(message, { transfer: moved });

// compiled from its bytes, because not every server gives .wasm files their type
const compiled = (async () => {
  const response = await fetch(new URL("../dist/hemog.wasm", import.meta.url));
  if (!response.ok) throw new Error(`the engine didn't load: ${response.status}`);
  return WebAssembly.compile(await response.arrayBuffer());
})();
interface Engine {
  render(template: string, options: RenderOptions, review: boolean): Promise<Card>;
  boxes(template: string, options: RenderOptions): Promise<Place[]>;
}
const { boxes, render } = engine(() => compiled) as unknown as Engine;

// the page counts a drawing's time from here, so a slow download isn't taken for a slow drawing
const ready = () => answer({ ready: true });
compiled.then(ready, ready);

addEventListener("message", async ({ data: { template, marked, options } }: MessageEvent<Job>) => {
  try {
    await compiled;
    const from = performance.now();
    const { jpeg, complete, warnings } = await render(template, options, Boolean(marked));
    const ms = performance.now() - from;
    answer({ jpeg, complete, warnings, ms, places: marked ? await boxes(marked, options) : undefined }, [jpeg.buffer]);
  } catch (error) {
    answer({ error: (error as Error).message });
  }
});
