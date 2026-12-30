import { cleanUrl } from "./analyticsUrl";
import { isProductionHost } from "./productionHost";

/** The one Metrilark origin: `script-src` and `connect-src` in the CSP name it. */
const METRILARK_ORIGIN = "https://in.metrilark.com";

/**
 * Browser SDK 0.2.1. The path and the hash change together: both come from
 * `frontend/src/lib/integration/sdk-release.ts` in Klukvas/metrilark.
 */
const SDK_PATH = "/js/v0.2.1/script.js";
const SDK_INTEGRITY =
  "sha384-wPzAEGFzqxyC574UQ/m0XgWvsNsFYADMLzr0nHD6xdBLpXp+QgRVDqp6kemTGf4g";

/**
 * The pages Metrilark may see: public ones with nothing private in the path.
 *
 * The SDK reads the address bar itself, so an address cannot be cleaned on the
 * way in. It drops the query except campaign tags and guesses which path
 * segments are ids, and a guess is not enough for `/s/:token` or a record id.
 * An allowlist, so a new route stays unmeasured until somebody adds it here.
 */
const MEASURED_PATH =
  /^\/(?:login|register|forgot-password|pricing|privacy|terms|refund|(?:blog|compare|docs|features|guides)(?:\/[a-z0-9-]+)?)?\/?$/;

export function isMeasuredPath(pathname: string): boolean {
  return MEASURED_PATH.test(pathname);
}

interface MetrilarkTracker {
  readonly pageview: () => string | undefined;
  readonly destroy: () => void;
}

declare global {
  interface Window {
    metrilark?: MetrilarkTracker;
  }
}

let allowed = false;
let script: HTMLScriptElement | null = null;
let ready = false;
let lastUrl: string | null = null;

function shouldMeasure(): boolean {
  return allowed && isMeasuredPath(window.location.pathname);
}

function load(projectId: string): void {
  const element = document.createElement("script");
  element.async = true;
  element.src = `${METRILARK_ORIGIN}${SDK_PATH}`;
  element.setAttribute("integrity", SDK_INTEGRITY);
  element.crossOrigin = "anonymous";
  element.dataset.project = projectId;
  element.dataset.endpoint = `${METRILARK_ORIGIN}/v1/events`;
  // `auto` reports every history change by itself, private routes included.
  element.dataset.mode = "manual";
  element.addEventListener("load", () => {
    ready = true;
    // The visitor may have moved on or withdrawn while it was loading.
    trackMetrilarkPageView();
  });
  // A blocked or failed script stays in `script`, so it is not asked for again.
  script = element;
  document.head.appendChild(element);
}

/** Ends the tracker with its queue and timers. The next measured page starts a new one. */
function unload(): void {
  // Until it has run there is nothing to end; its load handler comes back here.
  if (!ready) return;
  window.metrilark?.destroy();
  // The SDK does not start while a tracker is published here.
  delete window.metrilark;
  script?.remove();
  script = null;
  ready = false;
  lastUrl = null;
}

/**
 * Reports the page in the address bar if Metrilark may see it, and shuts the
 * tracker down if it may not. Called on every route change.
 */
export function trackMetrilarkPageView(): void {
  if (!shouldMeasure()) {
    unload();
    return;
  }

  const projectId = import.meta.env.VITE_METRILARK_PROJECT_ID;
  if (!projectId || !isProductionHost()) return;
  if (!script) {
    load(projectId);
    return;
  }
  if (!ready) return;

  const url = cleanUrl(window.location.href);
  if (url === lastUrl) return;
  lastUrl = url;
  window.metrilark?.pageview();
}

/** Consent given: loads the script now, or on the first page it may see. */
export function startMetrilark(): void {
  allowed = true;
  trackMetrilarkPageView();
}

/** Consent withdrawn. The SDK keeps nothing on the device, so nothing is left to clear. */
export function stopMetrilark(): void {
  allowed = false;
  unload();
}
