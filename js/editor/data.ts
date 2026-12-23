// The names a template uses, and what they say here.

export type Values = Record<string, unknown>;
export interface Content { title: string; photo: "wide" | "tall" | "own"; background: string; text: string; accent: string; data: Values; items: Values[] }
/** Of a name: a line of text, a list of them, an image, or something only JSON can say. */
export type Kind = "text" | "list" | "image" | "json";
/** `each` is for a name of every item, inside `{{#items}}`. */
export interface Name { name: string; each: boolean; kind: Kind; used: boolean; value: unknown }

const BRAND = ["cover", "logo", "backdrop"]; // the engine's own, besides the title and the items
const ITEM = ["title", "badge", "photo"];

const isObject = (value: unknown): value is Values => typeof value === "object" && value !== null && !Array.isArray(value);
const isLine = (value: unknown) => ["string", "number", "boolean"].includes(typeof value);
export const isNothing = (value: unknown) => value == null || value === false || value === "" || (Array.isArray(value) && !value.length);

/** What `votes.staff` holds. */
export const read = (from: unknown, name: string) => name.split(".").reduce<unknown>((at, key) => (typeof at === "object" && at !== null && Object.hasOwn(at, key) ? (at as Values)[key] : undefined), from);

/** The same values with another one at `votes.staff`; undefined takes it away. */
export function write(into: Values, name: string, value: unknown): Values {
  const [key, ...rest] = name.split(".");
  const out = { ...into };
  if (rest.length) out[key] = write(isObject(into[key]) ? into[key] : {}, rest.join("."), value);
  else if (value === undefined) delete out[key];
  else out[key] = value;
  return out;
}

/** Every name that can be given a value: those of the template in their order, then what else there is. */
export function namesOf(text: string, { data, items }: Pick<Content, "data" | "items">): Name[] {
  const found = new Map<string, Name>();
  const open: string[] = [];
  const add = (name: string, each: boolean, kind: Kind | undefined, used: boolean) => {
    const key = `${each} ${name}`;
    const all = each ? items.map((item) => read(item, name)) : [read(data, name)];
    const value = all.every((one) => one === all[0]) ? all[0] : all;
    const own: Kind = !each && Array.isArray(value) ? (value.every(isLine) ? "list" : "json") : value === undefined || isLine(value) ? "text" : "json";
    const known = found.get(key)?.kind;
    // an image is one wherever it is, and an empty name is what the template does with it
    found.set(key, { name, each, used, value, kind: kind === "image" || known === "image" ? "image" : own === "text" && value === undefined ? (kind ?? known ?? own) : own });
  };
  for (const { 1: mark, 2: name, index } of text.matchAll(/\{\{\s*([#^/!]?)\s*([^{}]*?)\s*\}\}/g)) {
    if (mark === "!") continue;
    if (mark === "/") {
      open.pop();
      continue;
    }
    const inside = open.at(-1);
    if (mark) open.push(mark === "#" ? name : "");
    if (name === ".") {
      if (inside && inside !== "items") add(inside, false, "list", true);
      continue;
    }
    const [first] = name.split(".");
    // what a list holds comes before what is around it
    const list = inside && inside !== "items" ? read(data, inside) : undefined;
    const holder = Array.isArray(list) ? list[0] : list;
    if (!name || (isObject(holder) && Object.hasOwn(holder, first))) continue;
    const each = open.slice(0, mark === "#" ? -1 : undefined).includes("items");
    if (each && ITEM.includes(first)) continue;
    const image = !mark && /<img\b[^>]*\bsrc\s*=\s*["']?\s*$/i.test(text.slice(0, index));
    const own = each && !(Object.hasOwn(data, first) && !items.some((item) => Object.hasOwn(item, first)));
    if (!own && (["title", "items"].includes(first) || BRAND.includes(first))) continue;
    add(name, own, image ? "image" : undefined, true);
  }
  const has = (name: string, each: boolean) => [...found.values()].some((other) => other.each === each && other.name.split(".")[0] === name);
  for (const name of Object.keys(data)) if (!has(name, false)) add(name, false, undefined, false);
  for (const name of new Set(items.flatMap(Object.keys))) if (!ITEM.includes(name) && !has(name, true)) add(name, true, undefined, false);
  return [...found.values()];
}

/** The data and the items with an image for every name that wants one: `own`, or a sample where there would be one. */
export function withImages<Image>(text: string, content: Pick<Content, "data" | "items">, own: (name: string) => Image | undefined, sample: Image) {
  let { data, items } = content;
  for (const { name, each, kind, value } of namesOf(text, content)) {
    if (kind !== "image") continue;
    // the address of an image, as a site has it, is as good as the image here
    const image = own(each ? `items.${name}` : name) ?? (name === "avatar" || !isNothing(value) ? sample : undefined);
    if (each) items = items.map((item) => write(item, name, image));
    else data = write(data, name, image);
  }
  return { data, items };
}

/** The names under which a value can be shown: itself, or the lines inside it. */
export const leaves = (name: string, value: unknown): string[] => (isObject(value) ? Object.entries(value).flatMap(([key, inner]) => leaves(`${name}.${key}`, inner)) : [name]);

export const asJson = ({ title, items, data }: Pick<Content, "title" | "items" | "data">) => JSON.stringify({ title, ...data, items }, null, 2);

/** Reads what `asJson` writes, the options of `render`, or just a list of items. Throws what is wrong with it. */
export function fromJson(text: string): Partial<Pick<Content, "title" | "items" | "data">> {
  const all: unknown = JSON.parse(text);
  if (!Array.isArray(all) && !isObject(all)) throw new Error('This should be names and values, such as {"platform": "PS5"}.');
  const { title, items, data, ...rest } = Array.isArray(all) ? ({ items: all } as Values) : all;
  if (items !== undefined && !(Array.isArray(items) && items.every(isObject))) throw new Error('"items" should be a list, such as [{"title": "One"}].');
  const values: Values = isObject(data) ? { ...rest, ...data } : data === undefined ? rest : { ...rest, data };
  // pictures come from the page, not from here
  for (const name of BRAND) delete values[name];
  return { ...(title !== undefined && { title: String(title) }), ...(items !== undefined && { items: items as Values[] }), ...(!Array.isArray(all) && { data: values }) };
}
