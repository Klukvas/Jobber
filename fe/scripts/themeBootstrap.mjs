// Guards the inline first-paint theme script in every prerendered snapshot.
//
// The script in `index.html` puts the saved theme on <html> before first paint.
// Without it a dark-theme visitor sees a light frame on every prerendered page,
// so a snapshot that lost, duplicated or moved it fails the build.

import { JSDOM } from "jsdom";

/** Matches `THEME_STORAGE_KEY` in `src/stores/themeStore.ts`. */
export const THEME_BOOTSTRAP_MARKER = "jobber-theme";

function findBootstrapScripts(document) {
  // Only classic inline scripts run before first paint: external ones and
  // data blocks (JSON-LD) that merely mention the key never count.
  return [...document.querySelectorAll(
      'script:not([src]):not([type]), script[type="text/javascript"]:not([src])',
    )].filter((script) =>
    script.textContent.includes(THEME_BOOTSTRAP_MARKER),
  );
}

/** Throws Error(`[prerender] ${route}: theme bootstrap missing|duplicated|not in <head>`). */
export function validateThemeBootstrap(html, route) {
  const dom = new JSDOM(html);
  try {
    const { document } = dom.window;
    const scripts = findBootstrapScripts(document);
    if (scripts.length === 0) {
      throw new Error(`[prerender] ${route}: theme bootstrap missing`);
    }
    if (scripts.length > 1) {
      throw new Error(`[prerender] ${route}: theme bootstrap duplicated`);
    }
    if (!document.head.contains(scripts[0])) {
      throw new Error(`[prerender] ${route}: theme bootstrap not in <head>`);
    }
  } finally {
    dom.window.close();
  }
}
