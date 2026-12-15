import { CAMPAIGN_VALUE, cleanPath } from "./analyticsUrl";
import { CONSENT_CHANGE_EVENT, CONSENT_RESET_EVENT, getStoredConsent } from "./consent";

const key = "cursopus.ft.v1";
const ttl = 30 * 24 * 60 * 60 * 1000;
const labels = ["utm_source", "utm_medium", "utm_campaign", "ref"] as const;
export type Attribution = Partial<Record<typeof labels[number] | "landing_path" | "referrer_host", string>>;
type Touch = { at: number; data: Attribution };
let sessionTouch: Touch | undefined;
let first: Touch | undefined;

function sanitize(input: Attribution): Attribution {
  const data: Attribution = {};
  for (const name of labels) {
    const value = input[name];
    if (typeof value === "string" && CAMPAIGN_VALUE.test(value)) data[name] = value.toLowerCase();
  }
  if (typeof input.landing_path === "string") {
    const path = cleanPath(input.landing_path.split(/[?#]/)[0]);
    if (path.startsWith("/") && !path.startsWith("//") && path.length <= 256) data.landing_path = path;
  }
  const host = input.referrer_host;
  if (typeof host === "string" && /^[a-z0-9.-]{1,253}$/.test(host) &&
      /[a-z0-9]/.test(host) && host.replace(/^www\./, "") !== location.hostname.replace(/^www\./, "")) {
    data.referrer_host = host;
  }
  return data;
}

function syncStorage() {
  try {
    if (getStoredConsent() !== "accepted") {
      localStorage.removeItem(key);
      first = sessionTouch;
      return;
    }
    const raw = localStorage.getItem(key);
    if (raw) {
      try {
        const saved = JSON.parse(raw) as Touch;
        const age = Date.now() - saved.at;
        if (typeof saved.at === "number" && age >= 0 && age < ttl && saved.data && typeof saved.data === "object") {
          first = { at: saved.at, data: sanitize(saved.data) };
          return;
        }
      } catch { /* Replace an unreadable record with the current visit. */ }
      localStorage.removeItem(key);
    }
    if (first && Date.now() - first.at < ttl) localStorage.setItem(key, JSON.stringify(first));
  } catch { /* Storage can be unavailable in private browsing. */ }
}

function consentChangedInAnotherTab(event: StorageEvent) {
  if (event.key === "cookie-consent" || event.key === null) syncStorage();
}

export function captureFirstTouch() {
  if (navigator.webdriver || (first && Date.now() - first.at < ttl)) return;
  const params = new URLSearchParams(location.search);
  const input: Attribution = { landing_path: location.pathname };
  for (const name of labels) input[name] = params.get(name) ?? undefined;
  try {
    const url = new URL(document.referrer);
    if (["https:", "http:"].includes(url.protocol)) input.referrer_host = url.hostname.toLowerCase();
  } catch { /* No external referrer. */ }
  sessionTouch = { at: Date.now(), data: sanitize(input) };
  first = sessionTouch;
  syncStorage();
  window.addEventListener("storage", consentChangedInAnotherTab);
  window.addEventListener(CONSENT_CHANGE_EVENT, syncStorage);
  window.addEventListener(CONSENT_RESET_EVENT, syncStorage);
}

export function getAttribution(): Attribution | undefined {
  return first && Date.now() - first.at < ttl ? first.data : undefined;
}
