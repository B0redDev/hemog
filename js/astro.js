import { render, wall } from "hemog";

async function read(photo, base) {
  if (!photo || photo instanceof Uint8Array || photo instanceof ArrayBuffer) return photo;
  // an imported image knows its original file, which is there during a build and in development
  if (photo.fsPath) {
    try {
      const { readFile } = await import("node:fs/promises");
      return await readFile(photo.fsPath);
    } catch {
      // deployed: fetch it from the site instead
    }
  }
  // a path on the site is a file in public/ while there is no site yet
  if (typeof photo === "string" && photo.startsWith("/") && !photo.startsWith("//") && !photo.split("/").includes("..")) {
    try {
      const { readFile } = await import("node:fs/promises");
      return await readFile(`public${decodeURI(photo.split(/[?#]/, 1)[0])}`);
    } catch {
      // deployed, or drawn by a route of its own
    }
  }
  try {
    const response = await fetch(new URL(photo.src ?? photo, base));
    return response.ok ? await response.arrayBuffer() : null;
  } catch {
    return null;
  }
}

const isImage = (value) =>
  value instanceof Uint8Array || value instanceof ArrayBuffer || value instanceof URL || (value?.src && value.format);

/** A template's data, with its images read: one that can't be is "", the empty image. */
async function readData(data, base, template) {
  const entries = await Promise.all(
    // an image that the template never names would be fetched for nothing
    Object.entries(data ?? {}).filter(([key]) => template.includes(key)).map(async ([key, value]) => [key, isImage(value) ? ((await read(value, base)) ?? "") : value]),
  );
  return Object.fromEntries(entries);
}

/** An endpoint that draws the card `describe` returns. */
export function card(describe) {
  return async function GET(context) {
    const { title, items = [], template, data, shape, ...options } = await describe(context);
    const photos = await Promise.all([...items].map(async ({ photo, ...item }) => ({ ...(template ? await readData(item, context.url, template) : item), photo: await read(photo, context.url) })));
    const { jpeg, complete, warnings } = template
      ? await render(template, { ...options, title, items: photos, data: await readData(data, context.url, template) })
      : await wall(title, photos, { ...options, shape });
    for (const warning of warnings) console.warn(`hemog: ${context.url.pathname}: ${warning}`);
    if (!complete) console.warn(`hemog: ${context.url.pathname}: a photo couldn't be read, so the card is drawn without it`);
    // an incomplete card may be missing a photo that will be back soon
    const age = complete ? 86400 : 600;
    return new Response(jpeg, { headers: { "Content-Type": "image/jpeg", "Cache-Control": `public, max-age=${age}` } });
  };
}
