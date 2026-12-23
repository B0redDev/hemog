import { card } from "hemog/astro";

import { posts } from "../posts";

export const GET = card(() => ({
  title: "Latest posts",
  items: posts.map(({ cover, title }) => ({ photo: cover, title })),
}));
