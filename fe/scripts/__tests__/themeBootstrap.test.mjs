import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import {
  THEME_BOOTSTRAP_MARKER,
  validateThemeBootstrap,
} from "../themeBootstrap.mjs";
import { THEME_COLOR, THEME_STORAGE_KEY } from "../../src/stores/themeStore";

const feRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const indexHtml = fs.readFileSync(path.join(feRoot, "index.html"), "utf8");
const themeInit = fs.readFileSync(path.join(feRoot, "public/theme-init.js"), "utf8");

const TAG = '<script src="/theme-init.js?v=0123abcd"></script>';
const INLINE = `<script>localStorage.getItem("${THEME_BOOTSTRAP_MARKER}")</script>`;
const page = ({ head = TAG, body = "" } = {}) =>
  `<!doctype html><html class="light"><head><meta charset="UTF-8">${head}</head><body>${body}</body></html>`;

describe("validateThemeBootstrap", () => {
  it("accepts the real index.html", () => {
    expect(() => validateThemeBootstrap(indexHtml, "/")).not.toThrow();
  });

  it("accepts the script tag in the head", () => {
    expect(() => validateThemeBootstrap(page(), "/pricing")).not.toThrow();
  });

  it("accepts it before a stylesheet and a module script", () => {
    const head = `${TAG}<link rel="stylesheet" href="/a.css"><script type="module" src="/a.js"></script>`;
    expect(() => validateThemeBootstrap(page({ head }), "/x")).not.toThrow();
  });

  it("rejects a snapshot without the script", () => {
    expect(() => validateThemeBootstrap(page({ head: "" }), "/x")).toThrow(
      "[prerender] /x: theme bootstrap missing",
    );
  });

  it("rejects a duplicated script", () => {
    expect(() => validateThemeBootstrap(page({ head: TAG + TAG }), "/x")).toThrow(
      "[prerender] /x: theme bootstrap duplicated",
    );
  });

  it("rejects a script that sits in the body", () => {
    expect(() => validateThemeBootstrap(page({ head: "", body: TAG }), "/x")).toThrow(
      "[prerender] /x: theme bootstrap not in <head>",
    );
  });

  it.each([
    ["async", '<script async src="/theme-init.js?v=0123abcd"></script>', "must not be async or defer"],
    ["defer", '<script defer src="/theme-init.js?v=0123abcd"></script>', "must not be async or defer"],
    ["module", '<script type="module" src="/theme-init.js?v=0123abcd"></script>', "must be a classic script"],
  ])("rejects a %s script", (_name, head, message) => {
    expect(() => validateThemeBootstrap(page({ head }), "/x")).toThrow(message);
  });

  it("rejects an unversioned src", () => {
    expect(() =>
      validateThemeBootstrap(page({ head: '<script src="/theme-init.js"></script>' }), "/x"),
    ).toThrow("has a bad src");
  });

  it("rejects the inline bootstrap even next to the file", () => {
    expect(() => validateThemeBootstrap(page({ head: TAG + INLINE }), "/x")).toThrow(
      "[prerender] /x: theme bootstrap is inline",
    );
    expect(() => validateThemeBootstrap(page({ head: INLINE }), "/x")).toThrow("is inline");
  });

  it("rejects a script placed after a stylesheet", () => {
    const head = `<link rel="stylesheet" href="/a.css">${TAG}`;
    expect(() => validateThemeBootstrap(page({ head }), "/x")).toThrow("after a stylesheet");
  });

  it("does not count JSON-LD that mentions the key", () => {
    const ld = `<script type="application/ld+json">{"x":"${THEME_BOOTSTRAP_MARKER}"}</script>`;
    expect(() => validateThemeBootstrap(page({ head: TAG + ld }), "/x")).not.toThrow();
  });
});

describe("theme-init.js cache busting", () => {
  it("is pinned in index.html by the first 8 hex of its sha256", () => {
    const expected = crypto.createHash("sha256").update(themeInit).digest("hex").slice(0, 8);
    const src = new JSDOM(indexHtml).window.document.head
      .querySelector('script[src^="/theme-init.js"]')
      ?.getAttribute("src");
    expect(
      src,
      `theme-init.js changed: set index.html to /theme-init.js?v=${expected}`,
    ).toBe(`/theme-init.js?v=${expected}`);
  });
});

describe("public/theme-init.js", () => {
  function runPage(setup) {
    const dom = new JSDOM(
      '<!doctype html><html class="light"><head><meta name="theme-color" content="#000000"></head><body></body></html>',
      {
        runScripts: "outside-only",
        // localStorage needs a real origin; an opaque one throws for every case.
        url: "https://cursopus.test/",
      },
    );
    setup(dom.window);
    dom.window.eval(themeInit);
    const { document } = dom.window;
    const result = {
      classes: [...document.documentElement.classList],
      themeColor: document.querySelector('meta[name="theme-color"]').getAttribute("content"),
    };
    dom.window.close();
    return result;
  }

  const run = (setup) => runPage(setup).classes;

  const store = (value) => (window) =>
    window.localStorage.setItem(THEME_BOOTSTRAP_MARKER, value);

  it("uses the key the theme store persists under", () => {
    expect(THEME_STORAGE_KEY).toBe(THEME_BOOTSTRAP_MARKER);
    expect(themeInit).toContain(`"${THEME_BOOTSTRAP_MARKER}"`);
  });

  it("applies a stored dark theme and drops light", () => {
    expect(run(store(JSON.stringify({ state: { theme: "dark" }, version: 0 })))).toEqual(["dark"]);
  });

  it("keeps light for a stored light theme", () => {
    expect(run(store(JSON.stringify({ state: { theme: "light" }, version: 0 })))).toEqual(["light"]);
  });

  it("sets the theme-color meta to the page background of the saved theme", () => {
    const dark = store(JSON.stringify({ state: { theme: "dark" }, version: 0 }));
    expect(runPage(dark).themeColor).toBe(THEME_COLOR.dark);
    expect(runPage(() => {}).themeColor).toBe(THEME_COLOR.light);
  });

  it("finds the theme-color meta: index.html declares it before the script", () => {
    const { head } = new JSDOM(indexHtml).window.document;
    const meta = head.querySelector('meta[name="theme-color"]');
    const script = head.querySelector('script[src^="/theme-init.js"]');
    expect(meta.getAttribute("content")).toBe(THEME_COLOR.light);
    expect(meta.compareDocumentPosition(script) & 4).toBeTruthy();
  });

  it("falls back to light with nothing stored", () => {
    expect(run(() => {})).toEqual(["light"]);
  });

  it("falls back to light for corrupt JSON", () => {
    expect(run(store("{not json"))).toEqual(["light"]);
  });

  it("falls back to light when storage throws", () => {
    const classes = run((window) => {
      Object.defineProperty(window, "localStorage", {
        get() {
          throw new Error("blocked");
        },
      });
    });
    expect(classes).toEqual(["light"]);
  });
});
