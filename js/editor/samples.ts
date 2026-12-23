import type { Content } from "./data.ts";

// What the cards in the editor show: made up, and drawn here, so that nothing has to be downloaded.

const SAMPLES: [string, number][] = [
  ["Night train to Lisbon", 9.1], ["A week in the Dolomites", 8.7], ["Bread without kneading", 8.2], ["The last record shop", 7.9],
  ["Rowing at dawn", 8.5], ["Tokyo after the rain", 9.4], ["Gardens on a balcony", 7.6], ["Old maps, new roads", 8.0],
  ["Sourdough, day nine", 7.2], ["Lighthouses of Brittany", 8.9], ["The quiet side of Rome", 8.4], ["Film cameras still work", 7.8],
];
export const DATA = {
  site: "Example site",
  date: "2026-03-14",
  category: "Travel",
  author: "Ada Lovelace",
  rating: "8.5",
  excerpt: "Twelve hours, two borders and one very good breakfast: what the slow way to get there is like.",
};
export const LONG = "Everything we learned, broke, rebuilt and measured while moving ten years of photo-heavy social cards from a headless browser to a tiny engine that fits inside a worker, and why we would gladly do all of it again next year";

export const LOGO = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="64"><rect width="64" height="64" fill="#dc1f3a"/><path d="M10 48 26 20l10 15 6-8 12 21z" fill="#0a0a0a"/><rect x="80" y="14" width="120" height="16" fill="#ece9e4"/><rect x="80" y="40" width="80" height="10" fill="#ece9e4"/></svg>',
);
export const ITEMS = SAMPLES.map(([title, badge]) => ({ title, badge }));

/** What the cards show until something else is given. */
export const SAMPLE: Content = { title: "How we made our share images twice as fast", photo: "wide", background: "#0a0a0a", text: "#ece9e4", accent: "#dc1f3a", data: DATA, items: ITEMS };

async function jpegOf(canvas: OffscreenCanvas) {
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 });
  return new Uint8Array(await blob.arrayBuffer());
}

/** A sample photo: sky, sun and hills, whose colors and shapes follow `seed`. */
function scene(width: number, height: number, seed = 0) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d")!;
  const hue = (210 + seed * 67) % 360;
  const sky = context.createLinearGradient(0, 0, 0, height * 0.75);
  sky.addColorStop(0, `hsl(${hue} 43% 43%)`);
  sky.addColorStop(1, `hsl(${(hue + 180) % 360} 82% 79%)`);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#ffe6ad";
  context.beginPath();
  const sun = 0.2 + ((0.46 + seed * 0.29) % 1) * 0.6;
  context.arc(width * sun, height * (0.42 - (seed % 4) * 0.06), Math.min(width, height) * (0.11 + (seed % 3) * 0.04), 0, 2 * Math.PI);
  context.fill();
  const bend = (seed % 2 ? -1 : 1) * (1 + (seed % 3) * 0.4);
  for (const [light, level, swell] of [[56, 0.62, 0.14], [36, 0.73, -0.12], [19, 0.85, 0.09]]) {
    context.fillStyle = `hsl(${(hue + 300) % 360} 24% ${light}%)`;
    context.beginPath();
    context.moveTo(0, height * level);
    context.bezierCurveTo(width * 0.3, height * (level - swell * bend), width * 0.65, height * (level + swell * bend), width, height * (level - (swell * bend) / 3));
    context.lineTo(width, height);
    context.lineTo(0, height);
    context.fill();
  }
  return jpegOf(canvas);
}

/** A sample avatar: head and shoulders. */
function portrait() {
  const canvas = new OffscreenCanvas(128, 128);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#4a6d8c";
  context.fillRect(0, 0, 128, 128);
  context.fillStyle = "#f2d3b8";
  context.beginPath();
  context.arc(64, 52, 26, 0, 2 * Math.PI);
  context.fill();
  context.beginPath();
  context.arc(64, 140, 52, 0, 2 * Math.PI);
  context.fill();
  return jpegOf(canvas);
}

/** A photo for each of the items, one to try in place of the first, and an avatar. */
export async function samples() {
  const [tall, avatar, ...photos] = await Promise.all([
    scene(1000, 1400),
    portrait(),
    ...SAMPLES.map((_, i) => (i ? scene(800, 1000, i + 1) : scene(1600, 1000))),
  ]);
  return { tall, avatar, photos };
}
