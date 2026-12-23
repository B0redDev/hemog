#!/usr/bin/env node
import { once } from "node:events";
import { realpathSync, statSync, watch } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const USAGE = "Usage: hemog preview <card.html> [--port 4400]";
const ROOT = dirname(fileURLToPath(import.meta.url));
// what the preview page is made of; one level deep and no leading dot, so nothing else can be named
const SERVED = /^\/(core\.js|(preview|dist|templates)\/\w[\w.-]*)$/;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
};

async function send(response, path, type, headers) {
  try {
    const body = await readFile(path);
    response.writeHead(200, { "content-type": type, "cache-control": "no-store", ...headers }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}

/** Serves the preview page for the template in `file`, and tells the page when it is saved. */
async function preview(file, port) {
  const pages = new Set(); // the open event streams
  let timer;
  // the folder, not the file: editors save by replacing it
  watch(dirname(file), (_, name) => {
    if (name !== basename(file)) return;
    clearTimeout(timer);
    timer = setTimeout(() => pages.forEach((page) => page.write("event: change\ndata:\n\n")), 50);
  });

  const server = createServer((request, response) => {
    // a page elsewhere that points its own name at 127.0.0.1 must not read the file
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(request.headers.host)) return response.writeHead(403).end();
    let path = request.url.split("?", 1)[0];
    if (path === "/file") return send(response, file, TYPES[".txt"], { "x-file-name": encodeURIComponent(basename(file)) });
    if (path === "/events") {
      response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store" });
      response.write(": watching\n\n");
      pages.add(response);
      return response.on("close", () => pages.delete(response));
    }
    if (path === "/preview/") path += "index.html";
    if (!SERVED.test(path)) return response.writeHead(404).end();
    send(response, join(ROOT, path), TYPES[extname(path)] ?? "application/octet-stream");
  });

  for (let at = port; ; at++) {
    server.listen(at, "127.0.0.1");
    try {
      await once(server, "listening");
      return server.address().port;
    } catch (error) {
      if (error.code !== "EADDRINUSE" || at === port + 10) throw error;
    }
  }
}

async function main(args) {
  let parsed;
  try {
    const options = { port: { type: "string", default: "4400" }, help: { type: "boolean", short: "h" } };
    parsed = parseArgs({ args, options, allowPositionals: true });
  } catch {
    // an unknown option: the usage says what there is
  }
  if (parsed?.values.help) return console.log(USAGE);
  const [command, file, ...rest] = parsed?.positionals ?? [];
  const port = Number(parsed?.values.port);
  if (command !== "preview" || !file || rest.length || !(Number.isInteger(port) && port >= 0 && port < 65536)) {
    console.error(USAGE);
    process.exitCode = 1;
    return;
  }
  try {
    if (!statSync(file).isFile()) throw new Error(`not a file: ${file}`);
    const at = await preview(realpathSync(file), port);
    console.log(`Previewing ${file} at http://127.0.0.1:${at}/preview/?live`);
  } catch (error) {
    console.error(`hemog: ${error.message}`);
    process.exit(1); // the watcher would keep it running
  }
}

// npx runs this through a symlink
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  await main(process.argv.slice(2));
}
