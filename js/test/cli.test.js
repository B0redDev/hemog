import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

  assert.match(await text(url), /hemog template editor/);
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
  assert.equal(await text("/file"), "<h1>saved</h1>");

  const put = (body, origin = url.origin) => fetch(new URL("/file", url), { method: "PUT", body, headers: { origin } });
  assert.equal((await put("<h1>edited</h1>")).status, 200);
  assert.equal(readFileSync(file, "utf8"), "<h1>edited</h1>");
  assert.match((await events.read()).value, /^event: change$/m);
  // the design beside it, and the files that it names
  assert.equal((await fetch(new URL("/file.json", url))).status, 404);
  const send = (path, body) => fetch(new URL(path, url), { method: "PUT", body, headers: { origin: url.origin } });
  assert.equal(await (await send("/beside/logo?ending=svg", "<svg/>")).text(), "card.logo.svg");
  assert.equal((await send("/beside/logo?ending=/../../x", "<svg/>")).status, 400);
  assert.equal((await send("/beside/other?ending=svg", "<svg/>")).status, 404);
  await send("/file.json", '{"brand": {"logo": "card.logo.svg", "font": "../nowhere.ttf"}}');
  assert.match((await events.read()).value, /^event: change$/m);
  assert.equal(await text("/beside/logo"), "<svg/>");
  for (const missing of ["font", "backdrop", "photo"]) assert.equal((await fetch(new URL(`/beside/${missing}`, url))).status, 404);
  assert.equal(readFileSync(join(folder, "card.logo.svg"), "utf8"), "<svg/>");
  await events.cancel();
  // another site can't write it, and nobody can fill the disk
  assert.equal((await put("<h1>evil</h1>", "http://evil.example")).status, 403);
  assert.equal((await put("x".repeat(2 << 20)).catch(() => ({ status: 413 }))).status, 413);
  assert.equal(readFileSync(file, "utf8"), "<h1>edited</h1>");
});

test("render draws the card and its difficult cases, and says what is wrong", (t) => {
  const folder = mkdtempSync(join(tmpdir(), "hemog-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const run = (html, json) => {
    writeFileSync(join(folder, "card.html"), html);
    if (json) writeFileSync(join(folder, "card.json"), JSON.stringify(json));
    const { status, stdout, stderr } = spawnSync(process.execPath, [cli, "render", join(folder, "card.html")], { encoding: "utf8" });
    return { status, said: stdout + stderr };
  };
  const good = run('<style>h1 { font-size: 80px; line-clamp: 3; --min-font-size: 40px }</style><h1>{{title}}</h1>{{#site}}<p>{{site}}</p>{{/site}}');
  assert.equal(good.status, 0);
  assert.match(good.said, /there is no card.json/);
  for (const name of ["card.jpg", "card-cases.jpg"]) assert.deepEqual([...readFileSync(join(folder, name)).subarray(0, 2)], [0xff, 0xd8]);
  assert.deepEqual(good.said.match(/^- .*/gm).map((line) => line.slice(0, 14)), ["- long title: "]);
  // the brand and the content beside it are used, and what is only missing in the hard cases isn't said
  const other = run('<h1 style="color: var(--accent)">{{title}}</h1>{{#guest}}<p>{{guest}}</p>{{/guest}}{{#gest}}x{{/gest}}', { brand: { background: "#101010", accent: "#181818" }, title: "Mine", data: { guest: "Ada" } });
  assert.match(other.said, /^- card: {{gest}} has no value: a typo/m);
  assert.match(other.said, /^- card, no photo, only a title: “Mine” is hard to read: its contrast with what is behind it is 1\.\d/m);
  assert.doesNotMatch(other.said, /guest/);
  const wrong = run("<span>x</span>");
  assert.equal(wrong.status, 1);
  assert.match(wrong.said, /unsupported element: <span>/);
});

test("a file that isn't there is empty until it is saved", { timeout: 10_000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), "hemog-"));
  const server = spawn(process.execPath, [cli, "preview", join(folder, "new.html"), "--port", "0"]);
  t.after(() => {
    server.kill();
    rmSync(folder, { recursive: true });
  });
  const [line] = await once(server.stdout, "data");
  const url = new URL("/file", String(line).match(/http:\S+/)[0]);
  const response = await fetch(url);
  assert.equal(response.headers.get("x-file-name"), "new.html");
  assert.equal(await response.text(), "");
  assert.ok(!existsSync(join(folder, "new.html")));
  assert.equal((await fetch(url, { method: "PUT", body: "<p>x</p>", headers: { origin: url.origin } })).status, 200);
  assert.equal(readFileSync(join(folder, "new.html"), "utf8"), "<p>x</p>");
});

test("anything but preview FILE prints the usage", () => {
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 5000 });
  for (const args of [[], ["serve", "a.html"], ["preview"], ["preview", "a.html", "b.html"], ["preview", "a.html", "--nope"]]) {
    const { status, stderr } = run(...args);
    assert.equal(status, 1, args.join(" "));
    assert.match(stderr, /^Usage:\n  hemog preview/);
  }
  const help = run("--help");
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^Usage:\n  hemog preview/);
});
