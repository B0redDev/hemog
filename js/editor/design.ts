// card.json: what is saved beside card.html, so that a site draws what was seen here.
import type { Content } from "./data.ts";

/** The files a design can name: those of the brand, and the photo it is tried with. */
export const FILES = ["font", "fontRegular", "logo", "backdrop", "photo"] as const;
export type File = (typeof FILES)[number];
export type Files = Partial<Record<File, string>>;
const COLORS = ["background", "text", "accent"] as const;

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** What differs from the samples is what is saved, besides the brand, which a site needs. */
export function toJson(content: Content, files: Files, sample: Content) {
  const { photo, ...brand } = files;
  const { background, text, accent } = content;
  const kept = (["title", "data", "items"] as const).filter((name) => JSON.stringify(content[name]) !== JSON.stringify(sample[name]));
  const out = { brand: { background, text, accent, ...brand }, ...(photo && { photo }), ...Object.fromEntries(kept.map((name) => [name, content[name]])) };
  return `${JSON.stringify(out, null, 2)}\n`;
}

/** Reads it. Nothing when the file is something else, which is then left alone. */
export function fromJson(text: string, sample: Content): { content: Content; files: Files } | undefined {
  let all: unknown;
  try {
    all = JSON.parse(text);
  } catch {
    return;
  }
  if (!isObject(all) || !isObject(all.brand)) return;
  const { brand, title, data, items } = all;
  const files: Files = {};
  for (const name of FILES) {
    const path = name === "photo" ? all.photo : brand[name];
    if (typeof path === "string" && path) files[name] = path;
  }
  const colors = Object.fromEntries(COLORS.flatMap((name) => (/^#[\da-f]{6}$/i.test(String(brand[name])) ? [[name, brand[name]]] : [])));
  const content: Content = {
    ...sample,
    ...colors,
    ...(typeof title === "string" && { title }),
    ...(isObject(data) && { data }),
    ...(Array.isArray(items) && items.every(isObject) && { items }),
    photo: files.photo ? "own" : "wide",
  };
  return { content, files };
}
