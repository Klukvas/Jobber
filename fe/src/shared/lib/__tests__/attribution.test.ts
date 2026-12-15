import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CONSENT_POLICY_VERSION, CONSENT_CHANGE_EVENT } from "../consent";

const key = "cursopus.ft.v1";
function consent(choice: string) {
  localStorage.setItem("cookie-consent", JSON.stringify({ choice, version: CONSENT_POLICY_VERSION }));
  window.dispatchEvent(new Event(CONSENT_CHANGE_EVENT));
}
const listeners = new Set<EventListenerOrEventListenerObject>();
beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  history.replaceState(null, "", "/");
  const add = window.addEventListener.bind(window);
  vi.spyOn(window, "addEventListener").mockImplementation((type, listener, options) => {
    if (type === "storage" || type === CONSENT_CHANGE_EVENT || type === "jobber:cookie-consent-reset") listeners.add(listener);
    add(type, listener, options);
  });
});
afterEach(() => {
  for (const listener of listeners) {
    window.removeEventListener("storage", listener);
    window.removeEventListener(CONSENT_CHANGE_EVENT, listener);
    window.removeEventListener("jobber:cookie-consent-reset", listener);
  }
  listeners.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("keeps the first page in memory until consent and drops persistence on withdrawal", async () => {
  consent("essential");
  history.replaceState(null, "", "/s/secret?utm_source=REDDIT&utm_medium=bad+space&code=secret");
  vi.spyOn(document, "referrer", "get").mockReturnValue("https://News.Example.org:8443/path?q=private");
  const { captureFirstTouch, getAttribution } = await import("../attribution");
  captureFirstTouch();
  history.replaceState(null, "", "/?utm_source=second");
  captureFirstTouch();
  const expected = { utm_source: "reddit", landing_path: "/s/:token", referrer_host: "news.example.org" };
  expect(getAttribution()).toEqual(expected);
  expect(localStorage.getItem(key)).toBeNull();
  consent("accepted");
  expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ data: expected });
  consent("essential");
  expect(localStorage.getItem(key)).toBeNull();
  expect(getAttribution()).toEqual(expected);
});
it("uses the saved first touch until the original 30-day expiry", async () => {
  vi.useFakeTimers();
  consent("accepted");
  const at = Date.now();
  localStorage.setItem(key, JSON.stringify({ at, data: { utm_source: "original" } }));
  history.replaceState(null, "", "/oauth/authorize?client_id=private&state=secret");
  vi.spyOn(document, "referrer", "get").mockReturnValue(location.origin + "/app");
  const { captureFirstTouch, getAttribution } = await import("../attribution");
  captureFirstTouch();
  expect(getAttribution()).toEqual({ utm_source: "original" });
  vi.setSystemTime(at + 30 * 86400000);
  expect(getAttribution()).toBeUndefined();
  captureFirstTouch();
  expect(getAttribution()).toEqual({ landing_path: "/oauth/authorize" });
});

it.each([
  ["cursopus.com", "www.cursopus.com"],
  ["www.cursopus.com", "cursopus.com"],
])("treats a visit to %s from %s as internal", async (hostname, referrer) => {
  vi.stubGlobal("location", new URL(`https://${hostname}/`));
  vi.spyOn(document, "referrer", "get").mockReturnValue(`https://${referrer}/app`);
  const { captureFirstTouch, getAttribution } = await import("../attribution");
  captureFirstTouch();
  expect(getAttribution()).toEqual({ landing_path: "/" });
});

it("skips capture and persistence during prerender", async () => {
  vi.stubGlobal("navigator", { webdriver: true });
  consent("accepted");
  const { captureFirstTouch, getAttribution } = await import("../attribution");
  captureFirstTouch();
  expect(getAttribution()).toBeUndefined();
  expect(localStorage.getItem(key)).toBeNull();
});
