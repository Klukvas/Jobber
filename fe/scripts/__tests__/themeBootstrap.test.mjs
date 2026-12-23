import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import {
  THEME_BOOTSTRAP_MARKER,
  validateThemeBootstrap,
} from "../themeBootstrap.mjs";
import { THEME_STORAGE_KEY } from "../../src/stores/themeStore";

const indexHtml = fs.readFileSync(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../index.html"),
  "utf8",
);

function extractBootstrapScript() {
  const dom = new JSDOM(indexHtml);
  const script = dom.window.document.head.querySelector("script:not([src])");
  expect(script?.textContent).toContain(THEME_BOOTSTRAP_MARKER);
  return script.textContent;
}

const INLINE = `<script>localStorage.getItem("${THEME_BOOTSTRAP_MARKER}")</script>`;
const page = ({ head = INLINE, body = "" } = {}) =>
  `<!doctype html><html class="light"><head><meta charset="UTF-8">${head}</head><body>${body}</body></html>`;

describe("validateThemeBootstrap", () => {
  it("accepts the real index.html", () => {
    expect(() => validateThemeBootstrap(indexHtml, "/")).not.toThrow();
  });

  it("accepts one inline script in the head", () => {
    expect(() => validateThemeBootstrap(page(), "/pricing")).not.toThrow();
  });

  it("rejects a snapshot without the script", () => {
    expect(() => validateThemeBootstrap(page({ head: "" }), "/x")).toThrow(
      "[prerender] /x: theme bootstrap missing",
    );
  });

  it("rejects a duplicated script", () => {
    expect(() =>
      validateThemeBootstrap(page({ head: INLINE + INLINE }), "/x"),
    ).toThrow("[prerender] /x: theme bootstrap duplicated");
  });

  it("rejects a script that sits in the body", () => {
    expect(() =>
      validateThemeBootstrap(page({ head: "", body: INLINE }), "/x"),
    ).toThrow("[prerender] /x: theme bootstrap not in <head>");
  });

  it("does not count an external script as the bootstrap", () => {
    const head = `<script src="/theme.js">${THEME_BOOTSTRAP_MARKER}</script>`;
    expect(() => validateThemeBootstrap(page({ head }), "/x")).toThrow(
      "theme bootstrap missing",
    );
  });
});

describe("the bootstrap script in index.html", () => {
  const script = extractBootstrapScript();

  function run(setup) {
    const dom = new JSDOM('<!doctype html><html class="light"><body></body></html>', {
      runScripts: "outside-only",
      // localStorage needs a real origin; an opaque one throws for every case.
      url: "https://cursopus.test/",
    });
    setup(dom.window);
    dom.window.eval(script);
    const classes = [...dom.window.document.documentElement.classList];
    dom.window.close();
    return classes;
  }

  const store = (value) => (window) =>
    window.localStorage.setItem(THEME_BOOTSTRAP_MARKER, value);

  it("uses the key the theme store persists under", () => {
    expect(THEME_STORAGE_KEY).toBe(THEME_BOOTSTRAP_MARKER);
  });

  it("applies a stored dark theme and drops light", () => {
    expect(run(store(JSON.stringify({ state: { theme: "dark" }, version: 0 })))).toEqual(["dark"]);
  });

  it("keeps light for a stored light theme", () => {
    expect(run(store(JSON.stringify({ state: { theme: "light" }, version: 0 })))).toEqual(["light"]);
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

describe("validateThemeBootstrap data blocks", () => {
  it("does not count JSON-LD that mentions the key", () => {
    const head = `<script type="application/ld+json">{"x":"${THEME_BOOTSTRAP_MARKER}"}</script>`;
    expect(() => validateThemeBootstrap(page({ head: INLINE + head }), "/x")).not.toThrow();
    expect(() => validateThemeBootstrap(page({ head }), "/x")).toThrow("missing");
  });
});
