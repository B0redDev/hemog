// The code that draws this card on each platform.
import type { Name } from "./data.ts";

export interface Snippet { label: string; how: string; code: string; note?: string }

const WORDPRESS = ["site", "author", "date", "category", "excerpt"];
const EMDASH = ["site", "author", "date", "entry"];

type Syntax = (value: unknown, indent?: string) => string;
const js: Syntax = (value) => JSON.stringify(value).replace(/"([A-Za-z_$][\w$]*)":/g, "$1: ").replace(/,(?=\S)/g, ", ");
const python: Syntax = (value) =>
  Array.isArray(value) ? `[${value.map((one) => python(one)).join(", ")}]`
  : typeof value === "object" && value !== null ? `{${Object.entries(value).map(([key, one]) => `${JSON.stringify(key)}: ${python(one)}`).join(", ")}}`
  : value === true ? "True" : value === false ? "False" : value == null ? "None" : JSON.stringify(value);
const phpText = (text: string) => `'${text.replace(/[\\']/g, "\\$&")}'`;
const php: Syntax = (value) =>
  Array.isArray(value) ? `[${value.map((one) => php(one)).join(", ")}]`
  : typeof value === "object" && value !== null ? `[${Object.entries(value).map(([key, one]) => `${phpText(key)} => ${php(one)}`).join(", ")}]`
  : typeof value === "string" ? phpText(value) : JSON.stringify(value ?? null);

/** `votes.staff` as an object, with the values the card is tried with. Images are the bytes of a file. */
function valuesOf(names: Name[], image: (name: string) => string) {
  const out: Record<string, unknown> = {};
  const files: Record<string, string> = {};
  for (const { name, kind, value } of names) {
    const [first, ...rest] = name.split(".");
    if (kind === "image") files[first] = image(first);
    else if (!rest.length) out[first] = value ?? "";
    else {
      let at = (out[first] = typeof out[first] === "object" && out[first] ? out[first] : {}) as Record<string, unknown>;
      for (const key of rest.slice(0, -1)) at = (at[key] ??= {}) as Record<string, unknown>;
      at[rest.at(-1)!] = value ?? "";
    }
  }
  return { out, files };
}

export function snippetsOf(file: string, names: Name[], title: string): Snippet[] {
  const used = names.filter((name) => name.used);
  const data = used.filter(({ each }) => !each);
  const ofItem = used.filter(({ each }) => each).map((name) => (Array.isArray(name.value) && name.kind === "json" ? { ...name, value: name.value[0] } : name));
  const list = (from: Name[], show: Syntax, pair: (key: string, value: string) => string, image: (name: string) => string) => {
    const { out, files } = valuesOf(from, image);
    return [...Object.entries(out).map(([key, value]) => pair(key, show(value))), ...Object.entries(files).map(([key, value]) => pair(key, value))].join(", ");
  };
  const jsPair = (key: string, value: string) => `${/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key)}: ${value}`;
  const jsData = list(data, js, jsPair, (name) => `readFileSync("${name}.jpg")`);
  const jsItem = list(ofItem, js, jsPair, (name) => `readFileSync("${name}.jpg")`);
  const pyPair = (key: string, value: string) => `${JSON.stringify(key)}: ${value}`;
  const pyData = list(data, python, pyPair, (name) => `Path("${name}.jpg").read_bytes()`);
  const pyItem = list(ofItem, python, pyPair, (name) => `Path("${name}.jpg").read_bytes()`);
  const phpPair = (key: string, value: string) => `${phpText(key)} => ${value}`;
  const phpImage = (name: string) => `new Image(file_get_contents('${name}.jpg'))`;
  const phpData = list(data, php, phpPair, phpImage);
  const phpItem = list(ofItem, php, phpPair, phpImage);
  const json = file.replace(/\.[^.]*$/, "") + ".json";
  const missing = (known: string[]) => {
    const others = [...new Set(data.map(({ name }) => name).filter((name) => !known.includes(name))), ...ofItem.map(({ name }) => `items' ${name}`)];
    return others.length ? `It has no ${others.join(", ")}: they stay empty there.` : undefined;
  };
  const texts = data.filter(({ kind, name }) => kind !== "image" && kind !== "list" && !name.includes("."));
  const beyond = data.filter((name) => !texts.includes(name)).map(({ name }) => name);
  return [
    {
      label: "JavaScript",
      how: "npm install hemog",
      code: `import { readFileSync, writeFileSync } from "node:fs";
import { render } from "hemog";
import { load } from "hemog/node";

const { template, brand } = load("${file}");
const { jpeg } = await render(template, {
  brand,
  title: ${JSON.stringify(title)},
  items: [{ photo: readFileSync("photo.jpg"), title: "A photo"${jsItem && `, ${jsItem}`} }],${jsData && `\n  data: { ${jsData} },`}
});
writeFileSync("card.jpg", jpeg);`,
    },
    {
      label: "Astro",
      how: `src/pages/og.jpg.ts, with ${file} and ${json} in the project's folder`,
      code: `import { card } from "hemog/astro";
import { load } from "hemog/node";
import photo from "../assets/photo.jpg";

const design = load("${file}");
export const GET = card(() => ({
  ...design,
  title: ${JSON.stringify(title)},
  items: [{ photo, title: "A photo"${list(ofItem, js, jsPair, () => "photo").replace(/^(?=.)/, ", ")} }],${data.length ? `\n  data: { ${list(data, js, jsPair, () => "photo")} },` : ""}
}));`,
    },
    {
      label: "Django",
      how: `settings.py, then a page's <head>. ${json} is read by itself`,
      code: `HEMOG = {"template": BASE_DIR / "${file}"${texts.some(({ name }) => name === "site") ? ', "site": "My site"' : ""}}

{% load hemog %}
<meta property="og:image" content="{% og_image post.title items${texts.filter(({ name }) => name !== "site").map(({ name }) => ` ${name}=post.${name}`).join("")} %}">`,
      note: beyond.length ? `The tag takes only text: ${beyond.join(", ")} stay empty there.` : undefined,
    },
    {
      label: "Python",
      how: "pip install hemog",
      code: `from pathlib import Path
from hemog import Item, load, render

design = load("${file}")
card = render(
    design.template,
    ${JSON.stringify(title)},
    [Item(Path("photo.jpg").read_bytes(), "A photo"${pyItem && `, data={${pyItem}}`})],${pyData && `\n    data={${pyData}},`}
    brand=design.brand,
)
Path("card.jpg").write_bytes(card.jpeg)`,
    },
    {
      label: "PHP",
      how: "composer require b0reddev/hemog && vendor/bin/hemog-install",
      code: `use Hemog\\{Hemog, Image, Item};

$design = Hemog::load('${file}');
$card = Hemog::render(
    $design->template,
    ${phpText(title)},
    [new Item(file_get_contents('photo.jpg'), 'A photo'${phpItem && `, data: [${phpItem}]`})],${phpData && `\n    [${phpData}],`}
    brand: $design->brand,
);
file_put_contents('card.jpg', $card->jpeg);`,
    },
    {
      label: "WordPress",
      how: "In the admin",
      code: `Settings → hemog → Import a design, then choose ${file} and ${json} together, with the font if you have one.`,
      note: missing(WORDPRESS),
    },
    { label: "EmDash", how: `astro.config.mjs. ${json} is read by itself`, code: `emdash({ plugins: [hemog({ template: "${file}" })] })`, note: missing(EMDASH) },
  ];
}
