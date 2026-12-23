import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { get } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../cli.js", import.meta.url));

test("preview serves the page and the file, and says when it is saved", { timeout: 10_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "hemog-"));
  const file = join(folder, "card.html");
  writeFileSync(file, "<h1>{{title}}</h1>");
  // as npx runs it
  symlinkSync(cli, join(folder, "hemog"));
  const server = spawn(process.execPath, [join(folder, "hemog"), "preview", file, "--port", "0"]);
  t.after(() => {
    server.kill();
    rmSync(folder, { recursive: true });
  });
  const [line] = await once(server.stdout, "data");
  const url = new URL(String(line).match(/http:\S+/)[0]);
  const text = async (path) => (await fetch(new URL(path, url))).text();

  assert.match(await text(url), /hemog template preview/);
  assert.match(await text("/core.js"), /export function engine/);
  assert.equal(await text("/file"), "<h1>{{title}}</h1>");

  // http.get sends the path and the Host as they are, which fetch doesn't
  const status = (path, host) =>
    new Promise((resolve, reject) => {
      const options = { host: "127.0.0.1", port: url.port, path, headers: host ? { host } : {} };
      get(options, (response) => resolve(response.resume().statusCode)).on("error", reject);
    });
  assert.equal(await status("/file", `localhost:${url.port}`), 200);
  assert.equal(await status("/file", "evil.example"), 403);
  for (const path of ["/package.json", "/../package.json", "/preview/../package.json", "/dist/..", "/%2e%2e/package.json"]) {
    assert.equal(await status(path), 404, path);
  }

  const events = (await fetch(new URL("/events", url))).body.pipeThrough(new TextDecoderStream()).getReader();
  await events.read(); // the greeting: from now on we are told
  // as editors save: a new file over the old one
  writeFileSync(join(folder, "new"), "<h1>saved</h1>");
  renameSync(join(folder, "new"), file);
  assert.match((await events.read()).value, /^event: change$/m);
  await events.cancel();
  assert.equal(await text("/file"), "<h1>saved</h1>");
});

test("anything but preview FILE prints the usage", () => {
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 5000 });
  for (const args of [[], ["serve", "a.html"], ["preview"], ["preview", "a.html", "b.html"], ["preview", "a.html", "--nope"]]) {
    const { status, stderr } = run(...args);
    assert.equal(status, 1, args.join(" "));
    assert.match(stderr, /^Usage: hemog preview/);
  }
  const help = run("--help");
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^Usage: hemog preview/);
});
