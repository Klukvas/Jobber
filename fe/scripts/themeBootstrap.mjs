// Guards the first-paint theme script in every prerendered snapshot.
//
// `public/theme-init.js` puts the saved theme on <html> before first paint.
// Without it a dark-theme visitor sees a light frame on every prerendered page,
// so a snapshot that lost, duplicated, moved or inlined it fails the build.
// It must be an external file: the production CSP blocks inline scripts.

import { JSDOM } from "jsdom";

/** Matches `THEME_STORAGE_KEY` in `src/stores/themeStore.ts`; theme-init.js reads this key. */
export const THEME_BOOTSTRAP_MARKER = "jobber-theme";

export const THEME_INIT_PATH = "/theme-init.js";

const THEME_INIT_SRC = /^\/theme-init\.js\?v=[0-9a-f]{8}$/;

const CLASSIC_SCRIPT = "script:not([type]), script[type='text/javascript']";

const isThemeInitSource = (script) => (script.getAttribute("src") || "").startsWith(THEME_INIT_PATH);

const isInlineBootstrap = (script) =>
  !script.hasAttribute("src") && script.textContent.includes(THEME_BOOTSTRAP_MARKER);

/** Throws Error(`[prerender] ${route}: theme bootstrap missing|duplicated|inline|not in <head>|...`). */
export function validateThemeBootstrap(html, route) {
  const dom = new JSDOM(html);
  const fail = (reason) => {
    throw new Error(`[prerender] ${route}: theme bootstrap ${reason}`);
  };
  try {
    const { document } = dom.window;
    // Inline copies never run under the prod CSP; JSON-LD and other data blocks are not classic scripts.
    if ([...document.querySelectorAll(CLASSIC_SCRIPT)].some(isInlineBootstrap)) {
      fail("is inline (blocked by the production CSP)");
    }
    const scripts = [...document.querySelectorAll("script[src]")].filter(isThemeInitSource);
    if (scripts.length === 0) fail("missing");
    if (scripts.length > 1) fail("duplicated");
    const [script] = scripts;
    if (!document.head.contains(script)) fail("not in <head>");
    if (!THEME_INIT_SRC.test(script.getAttribute("src"))) fail("has a bad src (expected /theme-init.js?v=<8 hex>)");
    if (script.hasAttribute("async") || script.hasAttribute("defer")) fail("must not be async or defer");
    if (script.hasAttribute("type") && script.type !== "text/javascript") fail("must be a classic script");
    const blocking = document.head.querySelector(
      'link[rel~="stylesheet"], script[type="module"], style',
    );
    if (blocking && script.compareDocumentPosition(blocking) & dom.window.Node.DOCUMENT_POSITION_PRECEDING) {
      fail("comes after a stylesheet or module script");
    }
  } finally {
    dom.window.close();
  }
}
