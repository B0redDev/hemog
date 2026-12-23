import type { ImageMetadata } from "astro";

const covers = import.meta.glob<{ default: ImageMetadata }>("./assets/*.jpg", { eager: true });

export const posts = Object.values(covers).map(({ default: cover }, i) => ({ cover, title: `Post number ${i + 1}` }));
