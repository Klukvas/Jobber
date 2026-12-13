import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";
import { routes } from "../../src/app/router";
import { STATIC_ROUTES } from "../prerenderRoutes.mjs";

const dirname = path.dirname(fileURLToPath(import.meta.url));
const config = fs.readFileSync(path.resolve(dirname, "../../nginx/default.conf"), "utf8");

function routerPaths(routes, parent = "/") {
  return routes.flatMap((route) => {
    const url = path.posix.resolve(parent, route.path ?? "");
    return [url, ...routerPaths(route.children ?? [], url)];
  });
}

it("serves every router path through a snapshot, SPA location or redirect", () => {
  const locations = [...config.matchAll(/^\s*location (=|\^~|~) (\S+) \{([^}]+)\}/gm)]
    .filter(([, , , body]) => /try_files \/index\.html|return 30[12]/.test(body));
  for (const url of new Set(routerPaths(routes))) {
    if (STATIC_ROUTES.includes(url) || ["/blog/:slug", "/s/:token", "/*"].includes(url)) continue;
    const served = locations.some(([, kind, pattern]) => {
      if (kind === "=") return url === pattern;
      if (kind === "^~") return url.startsWith(pattern);
      return new RegExp(pattern).test(url);
    });
    expect(served, url).toBe(true);
  }
});

it("returns 404 when no public file matches", () => {
  expect(config.match(/location \/ \{([^}]+)\}/)?.[1]).toMatch(/try_files [^;]* =404;/);
});
