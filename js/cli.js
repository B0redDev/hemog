#!/usr/bin/env node
import { once } from "node:events";
import { existsSync, realpathSync, statSync, watch } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const USAGE = "Usage: hemog preview <card.html> [--port 4400]";
const MAX_FILE = 1 << 20; // the engine takes 64 KB
const MAX_IMAGE = 32 << 20;
// the files of a design, named in the JSON beside it
const PIECES = /^\/beside\/(font|fontRegular|logo|backdrop|photo)$/;
const ENDINGS = ["ttf", "svg", "png", "jpg", "jpeg", "webp", "gif"];
const ROOT = dirname(fileURLToPath(import.meta.url));
// what the preview page is made of; one level deep and no leading dot, so nothing else can be named
const SERVED = /^\/(core\.js|(preview|dist|templates)\/\w[\w.-]*)$/;
const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
};

async function send(response, path, type, headers) {
  try {
    const body = await readFile(path);
    response.writeHead(200, { "content-type": type, "cache-control": "no-store", ...headers }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}

/** Writes the body of a request to `file`, and answers with its name. */
async function receive(request, response, file, most = MAX_FILE) {
  // a page elsewhere may send requests here, though it can't read the answers
  if (request.headers.origin !== `http://${request.headers.host}`) return response.writeHead(403).end();
  const parts = [];
  let size = 0;
  for await (const part of request) {
    size += part.length;
    if (size > most) return response.writeHead(413, { connection: "close" }).end();
    parts.push(part);
  }
  try {
    await writeFile(file, Buffer.concat(parts));
    response.writeHead(200, { "content-type": TYPES[".txt"] }).end(basename(file));
  } catch {
    response.writeHead(500).end();
  }
}

/** Serves the editor for the template in `file`, saves it, and tells the page when something else does. */
async function preview(file, port) {
  const pages = new Set(); // the open event streams
  let timer;
  // card.json for card.html: the brand, and what the card is tried with
  const stem = join(dirname(file), basename(file, extname(file)));
  const design = `${stem}.json`;
  const pieceOf = async (name) => {
    const { brand, ...rest } = JSON.parse(await readFile(design, "utf8"));
    const path = { ...rest, ...brand }[name];
    return typeof path === "string" && path ? resolve(dirname(file), path) : "";
  };
  // the folder, not the file: editors save by replacing it
  watch(dirname(file), (_, name) => {
    if (name !== basename(file) && name !== basename(design)) return;
    clearTimeout(timer);
    timer = setTimeout(() => pages.forEach((page) => page.write("event: change\ndata:\n\n")), 50);
  });

  const server = createServer((request, response) => {
    // a page elsewhere that points its own name at 127.0.0.1 must not read the file
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(request.headers.host)) return response.writeHead(403).end();
    let path = request.url.split("?", 1)[0];
    if (path === "/file" && request.method === "PUT") return receive(request, response, file);
    // one that isn't there yet is empty, and the first save makes it
    if (path === "/file" && !existsSync(file)) return response.writeHead(200, { "content-type": TYPES[".txt"], "x-file-name": encodeURIComponent(basename(file)) }).end();
    if (path === "/file") return send(response, file, TYPES[".txt"], { "x-file-name": encodeURIComponent(basename(file)) });
    if (path === "/file.json" && request.method === "PUT") return receive(request, response, design);
    if (path === "/file.json") return send(response, design, TYPES[".txt"]);
    const [, piece] = path.match(PIECES) ?? [];
    if (piece && request.method === "PUT") {
      const ending = new URLSearchParams(request.url.split("?")[1]).get("ending");
      if (!ENDINGS.includes(ending)) return response.writeHead(400).end();
      return receive(request, response, `${stem}.${piece}.${ending}`, MAX_IMAGE);
    }
    if (piece) return pieceOf(piece).catch(() => "").then((from) => send(response, from, "application/octet-stream"));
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
    const there = existsSync(file);
    if (there && !statSync(file).isFile()) throw new Error(`not a file: ${file}`);
    const at = await preview(there ? realpathSync(file) : resolve(file), port);
    console.log(`Editing ${file} at http://127.0.0.1:${at}/preview/?live`);
  } catch (error) {
    console.error(`hemog: ${error.message}`);
    process.exit(1); // the watcher would keep it running
  }
}

// npx runs this through a symlink
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  await main(process.argv.slice(2));
}
