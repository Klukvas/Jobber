import path from "node:path";

export const STATIC_ROUTES = [
  "/",
  "/pricing",
  "/blog",
  "/privacy",
  "/terms",
  "/refund",
  "/docs/mcp",
  "/compare",
  "/compare/huntr-alternative",
  "/compare/teal-alternative",
  "/guides/tailor-resume-with-claude",
  "/features/resume-tailoring",
  "/features/applications",
  "/features/resume-builder",
  "/features/cover-letters",
];

export const NOT_FOUND_RENDER_ROUTE = "/__not-found";

export function outPathFor(dist, route) {
  if (route === NOT_FOUND_RENDER_ROUTE) return path.join(dist, "404.html");
  return path.join(dist, route.slice(1), "index.html");
}
