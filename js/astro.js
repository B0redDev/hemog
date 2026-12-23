import { wall } from "hemog";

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
  try {
    const response = await fetch(new URL(photo.src ?? photo, base));
    return response.ok ? await response.arrayBuffer() : null;
  } catch {
    return null;
  }
}

/** An endpoint that draws the card `describe` returns. */
export function card(describe) {
  return async function GET(context) {
    const { title, items, ...options } = await describe(context);
    const photos = await Promise.all([...items].map(async (item) => ({ ...item, photo: await read(item.photo, context.url) })));
    const { jpeg, complete } = await wall(title, photos, options);
    // an incomplete card may be missing a photo that will be back soon
    const age = complete ? 86400 : 600;
    return new Response(jpeg, { headers: { "Content-Type": "image/jpeg", "Cache-Control": `public, max-age=${age}` } });
  };
}
