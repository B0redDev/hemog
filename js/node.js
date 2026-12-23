import { existsSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FILES = ["font", "fontRegular", "logo", "backdrop"];

/**
 * A design made in the editor: the template at `path`, and the brand saved beside it, in `card.json` for `card.html`,
 * with its files read.
 */
export function load(path) {
  const url = path instanceof URL ? path : pathToFileURL(path);
  const template = readFileSync(url, "utf8");
  const beside = new URL(url.href.replace(/\.[^./]*$/, ".json"));
  const { brand = {} } = existsSync(beside) ? JSON.parse(readFileSync(beside, "utf8")) : {};
  const read = ([name, value]) => [name, FILES.includes(name) && value ? readFileSync(new URL(encodeURI(value), beside)) : value];
  return { template, brand: Object.fromEntries(Object.entries(brand).map(read)) };
}
