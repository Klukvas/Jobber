import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RouteObject } from "react-router-dom";
import { routes } from "@/app/router";
import { isMeasuredPath } from "../metrilark";
import { PRODUCTION_HOSTNAME } from "../productionHost";

const PROJECT_ID = "mlk_prod_pk_test";

const tracker = { pageview: vi.fn(), destroy: vi.fn() };

function visit(path: string, hostname = PRODUCTION_HOSTNAME) {
  const url = new URL(path, "https://cursopus.com");
  vi.stubGlobal("location", {
    origin: url.origin,
    hostname,
    href: url.href,
    pathname: url.pathname,
    search: url.search,
  });
}

function scripts() {
  return document.head.querySelectorAll("script");
}

/** What the browser does once the script has arrived: run it, then fire load. */
function finishLoading() {
  window.metrilark = tracker;
  scripts()[0].dispatchEvent(new Event("load"));
}

// The module keeps the tracker's state, so every test starts from a fresh one.
async function freshMetrilark() {
  vi.resetModules();
  return import("../metrilark");
}

beforeEach(() => {
  vi.clearAllMocks();
  document.head.innerHTML = "";
  delete window.metrilark;
  vi.stubEnv("VITE_METRILARK_PROJECT_ID", PROJECT_ID);
  visit("/");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("loading the script", () => {
  it("loads nothing while the setting is empty", async () => {
    vi.stubEnv("VITE_METRILARK_PROJECT_ID", "");
    const { startMetrilark, trackMetrilarkPageView } = await freshMetrilark();

    startMetrilark();
    trackMetrilarkPageView();

    expect(scripts()).toHaveLength(0);
  });

  it("adds the pinned tag when the setting has a value", async () => {
    const { startMetrilark } = await freshMetrilark();

    startMetrilark();

    expect(scripts()).toHaveLength(1);
    const [script] = scripts();
    expect(script.async).toBe(true);
    expect(
      Object.fromEntries(
        [...script.attributes].map(({ name, value }) => [name, value]),
      ),
    ).toMatchObject({
      src: "https://in.metrilark.com/js/v0.2.1/script.js",
      integrity:
        "sha384-wPzAEGFzqxyC574UQ/m0XgWvsNsFYADMLzr0nHD6xdBLpXp+QgRVDqp6kemTGf4g",
      crossorigin: "anonymous",
      "data-project": PROJECT_ID,
      "data-endpoint": "https://in.metrilark.com/v1/events",
      "data-mode": "manual",
    });
  });

  it("loads nothing before consent", async () => {
    const { trackMetrilarkPageView } = await freshMetrilark();

    trackMetrilarkPageView();

    expect(scripts()).toHaveLength(0);
  });

  // The prerenderer and the backend's headless Chrome run the same bundle.
  it.each(["localhost", "frontend"])("loads nothing on %s", async (hostname) => {
    visit("/", hostname);
    const { startMetrilark } = await freshMetrilark();

    startMetrilark();

    expect(scripts()).toHaveLength(0);
  });

  it("does not ask again for a script that was blocked", async () => {
    const { startMetrilark, trackMetrilarkPageView } = await freshMetrilark();
    startMetrilark();
    scripts()[0].dispatchEvent(new Event("error"));

    visit("/pricing");
    trackMetrilarkPageView();

    expect(scripts()).toHaveLength(1);
    expect(tracker.pageview).not.toHaveBeenCalled();
  });
});

describe("page views", () => {
  it("reports the entry page once, whichever of load and router is first", async () => {
    const { startMetrilark, trackMetrilarkPageView } = await freshMetrilark();
    startMetrilark();
    trackMetrilarkPageView();
    finishLoading();
    trackMetrilarkPageView();

    expect(tracker.pageview).toHaveBeenCalledOnce();
  });

  it("reports a move to another public page", async () => {
    const { startMetrilark, trackMetrilarkPageView } = await freshMetrilark();
    startMetrilark();
    finishLoading();

    visit("/pricing");
    trackMetrilarkPageView();

    expect(tracker.pageview).toHaveBeenCalledTimes(2);
    expect(scripts()).toHaveLength(1);
  });

  it.each([
    "/reset-password?email=a%40b.co&code=123456",
    "/oauth/authorize?client_id=x&state=secret",
    "/s/abc123",
    "/app/jobs/9f1c",
  ])("does not load on %s", async (path) => {
    visit(path);
    const { startMetrilark, trackMetrilarkPageView } = await freshMetrilark();

    startMetrilark();
    trackMetrilarkPageView();

    expect(scripts()).toHaveLength(0);
  });

  it("shuts down on the way into the app and starts again on the way back", async () => {
    const { startMetrilark, trackMetrilarkPageView } = await freshMetrilark();
    startMetrilark();
    finishLoading();

    visit("/app/jobs/9f1c");
    trackMetrilarkPageView();

    expect(tracker.pageview).toHaveBeenCalledOnce();
    expect(tracker.destroy).toHaveBeenCalledOnce();
    expect(window.metrilark).toBeUndefined();
    expect(scripts()).toHaveLength(0);

    visit("/");
    trackMetrilarkPageView();
    finishLoading();

    expect(tracker.pageview).toHaveBeenCalledTimes(2);
  });

  it("reports nothing when the script arrives after the visitor left for a private page", async () => {
    const { startMetrilark } = await freshMetrilark();
    startMetrilark();

    visit("/s/abc123");
    finishLoading();

    expect(tracker.pageview).not.toHaveBeenCalled();
    expect(tracker.destroy).toHaveBeenCalledOnce();
  });
});

describe("withdrawal", () => {
  it("destroys the tracker and stays silent", async () => {
    const { startMetrilark, stopMetrilark, trackMetrilarkPageView } =
      await freshMetrilark();
    startMetrilark();
    finishLoading();

    stopMetrilark();
    visit("/pricing");
    trackMetrilarkPageView();

    expect(tracker.destroy).toHaveBeenCalledOnce();
    expect(tracker.pageview).toHaveBeenCalledOnce();
    expect(scripts()).toHaveLength(0);
  });

  it("reports nothing when the script arrives after the withdrawal", async () => {
    const { startMetrilark, stopMetrilark } = await freshMetrilark();
    startMetrilark();
    stopMetrilark();

    finishLoading();

    expect(tracker.pageview).not.toHaveBeenCalled();
    expect(tracker.destroy).toHaveBeenCalledOnce();
  });
});

describe("isMeasuredPath", () => {
  /** Everything else in the router has to be readable by Metrilark. */
  const UNMEASURED =
    /^\/(?:print\/resume|oauth\/authorize|verify-email|reset-password|s\/|app(?:\/|$)|\*)/;

  function routePaths(tree: RouteObject[], prefix = ""): string[] {
    return tree.flatMap((route) => {
      const path = route.path?.replace(/^\//, "") ?? "";
      const full = [prefix, path].filter(Boolean).join("/");
      return [full, ...routePaths(route.children ?? [], full)];
    });
  }

  // A new route has to be a decision here, not an accident.
  it("decides every route in the router", () => {
    for (const path of new Set(routePaths(routes))) {
      const sample = `/${path.replace(/:\w+/g, "sample-value")}`;
      expect(isMeasuredPath(sample), sample).toBe(!UNMEASURED.test(sample));
    }
  });

  it.each(["/S/abc123", "/s/abc123/", "/blog/a/b", "/unknown", "/pricing/x"])(
    "refuses %s",
    (path) => {
      expect(isMeasuredPath(path)).toBe(false);
    },
  );
});
