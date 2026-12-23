import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { RenderError, wall } from "hemog";
import { frame } from "../core.js";

const native = fileURLToPath(new URL("../../python/hemog/bin/hemog", import.meta.url));
// cards make handy test photos
const photo = async (background) => (await wall(background, [], { brand: { background } })).jpeg;
const isJpeg = (data) => data[0] === 0xff && data[1] === 0xd8 && data.at(-2) === 0xff && data.at(-1) === 0xd9;

test("draws the same bytes as the native engine", { skip: !existsSync(native) }, async () => {
  const items = [
    { photo: await photo("#3366cc"), title: "Perché l'eredità è già qui, in a title that wraps", badge: 8.5 },
    { photo: await photo("#cc6633"), title: "Second" },
  ];
  for (const shape of ["portrait", "landscape"]) {
    const { jpeg, complete } = await wall("Latest reviews", items, { shape });
    const { stdout, status } = spawnSync(native, { input: frame("Latest reviews", items, { shape }) });
    assert.ok(complete && status === 0 && isJpeg(jpeg));
    assert.ok(stdout.equals(jpeg), `${shape} differs`);
  }
});

test("a missing or broken photo leaves the card incomplete", async () => {
  const good = await photo("#3366cc");
  for (const bad of [undefined, null, new Uint8Array(), new TextEncoder().encode("not an image"), good.slice(0, 5000)]) {
    const { jpeg, complete } = await wall("Reviews", [{ photo: bad, title: "Broken" }, { photo: good }]);
    assert.ok(isJpeg(jpeg) && !complete);
  }
});

test("unusable input is refused with a reason", async () => {
  await assert.rejects(wall("x", [], { brand: { accent: "red" } }), { name: "RenderError", message: /color/ });
  await assert.rejects(wall("x", [], { brand: { font: new Uint8Array(8) } }), RenderError);
  await assert.rejects(wall("x", [], { shape: "round" }), TypeError);
});

test("cards drawn at once don't mix", async () => {
  const titles = ["One", "Two", "Three"];
  const together = await Promise.all(titles.map((title) => wall(title, [])));
  for (const [i, title] of titles.entries()) assert.deepEqual(together[i].jpeg, (await wall(title, [])).jpeg);
});
