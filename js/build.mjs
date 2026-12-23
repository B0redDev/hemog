// Compiles the engine and the editor to dist/. The engine needs Blood and uv, which brings wasm-ld (see ./wasm-ld);
// with --editor, only the editor is built.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { build } from "rolldown";

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
mkdirSync(path("dist"), { recursive: true });
await build({
  input: { editor: path("editor/main.tsx"), "editor-worker": path("editor/worker.ts"), cases: path("editor/cases.ts") },
  external: /\/core\.js$/, // served beside it
  tsconfig: path("editor/tsconfig.json"),
  output: { dir: path("dist"), minify: true, chunkFileNames: "editor-[name].js", postBanner: "/* Includes Preact, MIT: preact-LICENSE.txt */" },
});
copyFileSync(path("node_modules/preact/LICENSE"), path("dist/preact-LICENSE.txt"));

if (!process.argv.includes("--editor")) {
  execFileSync(
    "blood",
    ["build", "hemog", "--target", "wasm32-unknown-unknown", "--emit", "cdylib", "-o", path("dist/hemog.wasm")],
    {
      cwd: path("../engine"),
      stdio: "inherit",
      env: { ...process.env, PATH: `${process.env.PATH}:${homedir()}/.blood/bin`, BLOOD_WASM_LD: path("wasm-ld"), BLOOD_CPU: "" },
    },
  );
  // inlined, because bundlers move JavaScript around and leave the files beside it behind
  const inline = (file, name) =>
    writeFileSync(path(`dist/${name}.js`), `export default "${readFileSync(path(file)).toString("base64")}";\n`);
  inline("dist/hemog.wasm", "engine");
  inline("../python/hemog/fonts/Geist-Bold.ttf", "font");
  inline("../python/hemog/fonts/Geist-Regular.ttf", "font-regular");
  copyFileSync(path("../LICENSE"), path("LICENSE"));
  copyFileSync(path("../python/hemog/fonts/OFL.txt"), path("dist/Geist-OFL.txt"));
}
