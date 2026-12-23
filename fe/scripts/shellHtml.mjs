// Post-processing for the HTML snapshots the prerenderer writes.
//
// A prerendered page is a photograph of the running app, and the app puts
// state on `<body>` — which is fine until the same file is also the SPA
// fallback. `dist/index.html` is both: the prerendered landing page *and* what
// nginx serves for `/app/*`, for the auth routes and for anything unmatched.
// So a class the landing page had set was shipped to every route in the app,
// where nothing knew to take it off.

import { JSDOM } from "jsdom";

/**
 * Classes the running app owns on `<body>`, and must therefore never inherit
 * from the document it was served in.
 *
 * `landing-page` paints `<body>` in the landing palette. Baked into the
 * fallback shell it left the app's light theme drawn over a forced-dark
 * background.
 */
export const RUNTIME_BODY_CLASSES = Object.freeze(["landing-page"]);

// Edit only the parsed attribute's source range so quoting and unrelated markup survive.
function cleanAttribute(html, location, clean) {
  if (!location) return html;
  const { startOffset, endOffset } = location;
  const attribute = html.slice(startOffset, endOffset);
  const match = attribute.match(/^([^=]+=\s*)(["']?)(.*?)\2$/s);
  if (!match) return html;
  const [, prefix, quote, value] = match;
  const kept = clean(value);
  if (kept === value) return html;
  const before = html.slice(0, startOffset);
  const after = html.slice(endOffset);
  return kept ? `${before}${prefix}${quote}${kept}${quote}${after}` : before.trimEnd() + after;
}

// Navbar and consent measurements belong to the capturing viewport only.
function stripRootInsets(style) {
  const kept = style.replace(/(^|;)\s*--app-(?:top|bottom)-inset\s*:[^;]*(?=;|$)/g, "");
  return kept === style ? style : kept.replace(/^\s*;\s*/, "").trim();
}

function stripBodyClasses(value) {
  const classes = value.split(/\s+/);
  const kept = classes.filter((name) => !RUNTIME_BODY_CLASSES.includes(name));
  return kept.length === classes.length ? value : kept.filter(Boolean).join(" ");
}

export function stripRuntimeBodyClasses(html) {
  // Comments, scripts and inline CSS can contain literal <body> tags.
  const dom = new JSDOM(html, { includeNodeLocations: true });
  try {
    const { body, documentElement } = dom.window.document;
    // Work backwards so the original root offsets remain valid.
    const cleaned = cleanAttribute(html, dom.nodeLocation(body)?.attrs?.class, stripBodyClasses);
    return cleanAttribute(cleaned, dom.nodeLocation(documentElement)?.attrs?.style, stripRootInsets);
  } finally {
    dom.window.close();
  }
}
