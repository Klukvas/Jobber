import { expect, it } from "vitest";
import {
  NOT_FOUND_RENDER_ROUTE,
  STATIC_ROUTES,
  outPathFor,
} from "../prerenderRoutes.mjs";

it("maps the 404 separately from public marketing URLs", () => {
  expect(STATIC_ROUTES).toEqual(
    expect.arrayContaining([
      "/compare",
      "/compare/huntr-alternative",
      "/compare/teal-alternative",
      "/guides/tailor-resume-with-claude",
    ]),
  );
  expect(STATIC_ROUTES).not.toContain("/guides");
  expect(STATIC_ROUTES).toContain("/pricing");
  expect(STATIC_ROUTES).toContain("/features/resume-tailoring");
  expect(STATIC_ROUTES).not.toContain(NOT_FOUND_RENDER_ROUTE);
  expect(outPathFor("dist", NOT_FOUND_RENDER_ROUTE)).toBe("dist/404.html");
  expect(outPathFor("dist", "/")).toBe("dist/index.html");
  expect(outPathFor("dist", "/pricing")).toBe("dist/pricing/index.html");
});
