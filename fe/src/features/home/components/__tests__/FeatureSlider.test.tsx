import { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeatureSlider } from "../FeatureSlider";

const translate = vi.hoisted(() => vi.fn((key: string) => key));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: translate,
    i18n: { language: "en" },
  }),
  Trans: ({
    i18nKey,
    values,
  }: {
    i18nKey: string;
    values?: Record<string, unknown>;
  }) => (
    <span data-testid="trans" data-values={JSON.stringify(values)}>
      {i18nKey}
    </span>
  ),
}));

type ObserverCallback = (entries: IntersectionObserverEntry[]) => void;

class FakeObserver {
  static instances: FakeObserver[] = [];
  disconnected = false;
  callback: ObserverCallback;
  constructor(callback: ObserverCallback) {
    this.callback = callback;
    FakeObserver.instances.push(this);
  }
  observe = vi.fn();
  unobserve = vi.fn();
  takeRecords = () => [];
  disconnect = () => {
    this.disconnected = true;
  };
  emit(ratio: number) {
    this.callback([{ intersectionRatio: ratio } as IntersectionObserverEntry]);
  }
}

class FakeMedia {
  matches: boolean;
  listeners = new Set<(event: MediaQueryListEvent) => void>();
  constructor(matches: boolean) {
    this.matches = matches;
  }
  addEventListener = (_: string, fn: (event: MediaQueryListEvent) => void) =>
    this.listeners.add(fn);
  removeEventListener = (_: string, fn: (event: MediaQueryListEvent) => void) =>
    this.listeners.delete(fn);
  set(matches: boolean) {
    this.matches = matches;
    this.listeners.forEach((fn) => fn({ matches } as MediaQueryListEvent));
  }
}

let media: FakeMedia;

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

function renderSlider(strict = false) {
  const props = {
    isAuthenticated: false,
    onRegister: vi.fn(),
    onGoPlatform: vi.fn(),
    freeCredits: 30,
    priceUsd: 24,
  };
  const tree = (
    <MemoryRouter>
      <FeatureSlider {...props} />
    </MemoryRouter>
  );
  const view = render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return { ...view, props };
}

const observer = () => FakeObserver.instances[FakeObserver.instances.length - 1];
const selectedTab = () =>
  screen.getAllByRole("tab").find((tab) => tab.ariaSelected === "true");
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const show = (ratio = 1) => act(() => observer().emit(ratio));

beforeEach(() => {
  vi.useFakeTimers();
  FakeObserver.instances = [];
  media = new FakeMedia(false);
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  window.matchMedia = vi.fn(() => media) as unknown as typeof window.matchMedia;
  setVisibility("visible");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("FeatureSlider structure", () => {
  it("renders all four panels with copy, hiding only the inactive ones", () => {
    renderSlider();
    const panels = screen.getAllByRole("tabpanel", { hidden: true });
    expect(panels).toHaveLength(4);
    expect(panels.map((p) => p.getAttribute("aria-hidden"))).toEqual([
      "false",
      "true",
      "true",
      "true",
    ]);
    expect(panels[1]).toHaveAttribute("inert");
    expect(panels[0]).not.toHaveAttribute("inert");
    for (const id of ["track", "tailor", "write", "prepare"]) {
      expect(
        screen.getByTestId(`feature-panel-${id}`).querySelector("h3"),
      ).toHaveTextContent(`home.tour.${id}.title`);
    }
  });

  it("renders the expected bullet counts and wires tabs to panels", () => {
    renderSlider();
    const counts = ["track", "tailor", "write", "prepare"].map(
      (id) =>
        screen
          .getByTestId(`feature-panel-${id}`)
          .querySelectorAll('[data-testid="feature-copy"] li').length,
    );
    expect(counts).toEqual([3, 3, 2, 2]);
    const tab = screen.getByRole("tab", { name: "home.tour.write.tab" });
    expect(tab).toHaveAttribute("aria-controls", "slide-write");
    expect(screen.getByTestId("feature-panel-write")).toHaveAttribute(
      "aria-labelledby",
      "tab-write",
    );
  });

  it("uses roving tabindex with one selected tab", () => {
    renderSlider();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(tabs.filter((t) => t.ariaSelected === "true")).toHaveLength(1);
  });

  it("passes the raw commercial values into the price line", () => {
    renderSlider();
    expect(translate).toHaveBeenCalledWith("home.hero.proLink", { price: 24 });
    const trans = screen
      .getAllByTestId("trans")
      .find((node) => node.textContent === "home.tour.priceLine");
    expect(trans).toBeDefined();
    expect(JSON.parse(trans?.dataset.values ?? "{}")).toEqual({
      freeCredits: 30,
      proLink: "home.hero.proLink",
    });
  });

  it("calls the register or platform callback from the CTA", () => {
    const { props, unmount } = renderSlider();
    fireEvent.click(screen.getByRole("button", { name: "home.hero.cta" }));
    expect(props.onRegister).toHaveBeenCalledTimes(1);
    unmount();
    const signedIn = render(
      <MemoryRouter>
        <FeatureSlider
          isAuthenticated
          onRegister={vi.fn()}
          onGoPlatform={props.onGoPlatform}
          freeCredits={30}
          priceUsd={24}
        />
      </MemoryRouter>,
    );
    fireEvent.click(
      signedIn.getByRole("button", { name: "home.hero.ctaGoPlatform" }),
    );
    expect(props.onGoPlatform).toHaveBeenCalledTimes(1);
  });
});

describe("FeatureSlider keyboard and tabs", () => {
  it("wraps with arrows and jumps with Home and End, moving focus", () => {
    renderSlider();
    const list = screen.getByRole("tablist");
    fireEvent.keyDown(list, { key: "ArrowLeft" });
    expect(selectedTab()).toHaveAttribute("id", "tab-prepare");
    expect(document.activeElement).toBe(selectedTab());
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.keyDown(list, { key: "End" });
    expect(selectedTab()).toHaveAttribute("id", "tab-prepare");
    fireEvent.keyDown(list, { key: "Home" });
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
  });

  it("stops autoplay after a tab click until Play", () => {
    renderSlider();
    show(1);
    fireEvent.click(screen.getByRole("tab", { name: "home.tour.write.tab" }));
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-write");
    const toggle = screen.getByTestId("feature-play-toggle");
    expect(toggle).toHaveAttribute("data-state", "paused");
    fireEvent.click(toggle);
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-prepare");
  });
});

describe("FeatureSlider autoplay", () => {
  it("does not advance below 60% visibility", () => {
    renderSlider();
    show(0.5999);
    advance(30000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
  });

  it("advances at exactly 8000 ms once 60% visible, not at 7999", () => {
    renderSlider();
    show(0.6);
    advance(7999);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    advance(1);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("does not move focus or stop on automatic advance", () => {
    renderSlider();
    show(1);
    advance(8000);
    expect(document.activeElement).toBe(document.body);
    expect(screen.getByTestId("feature-play-toggle")).toHaveAttribute(
      "data-state",
      "playing",
    );
  });

  it("pauses on hover and restarts a full interval afterwards", () => {
    renderSlider();
    show(1);
    const region = screen.getByTestId("feature-slider");
    advance(7000);
    fireEvent.pointerEnter(region, { pointerType: "mouse" });
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.pointerLeave(region, { pointerType: "mouse" });
    advance(7999);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    advance(1);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("pauses while focus is inside and resumes when it leaves", () => {
    renderSlider();
    show(1);
    const tab = screen.getAllByRole("tab")[0];
    fireEvent.focus(tab);
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.blur(tab, { relatedTarget: document.body });
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("pauses while the document is hidden", () => {
    renderSlider();
    show(1);
    act(() => setVisibility("hidden"));
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    act(() => setVisibility("visible"));
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("Pause stops rotation and Play resumes it", () => {
    renderSlider();
    show(1);
    const toggle = screen.getByTestId("feature-play-toggle");
    fireEvent.click(toggle);
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.click(toggle);
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("Play while hovered waits for the hover to end", () => {
    renderSlider();
    show(1);
    const region = screen.getByTestId("feature-slider");
    const toggle = screen.getByTestId("feature-play-toggle");
    fireEvent.click(toggle);
    fireEvent.pointerEnter(region, { pointerType: "mouse" });
    fireEvent.click(toggle);
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.pointerLeave(region, { pointerType: "mouse" });
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("stays paused until every overlapping pause condition is released", () => {
    renderSlider();
    show(1);
    const region = screen.getByTestId("feature-slider");
    const tab = screen.getAllByRole("tab")[0];
    fireEvent.pointerEnter(region, { pointerType: "mouse" });
    fireEvent.focus(tab);
    fireEvent.pointerLeave(region, { pointerType: "mouse" });
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.blur(tab, { relatedTarget: document.body });
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("Play while focused clears the manual stop but waits for blur", () => {
    renderSlider();
    show(1);
    const toggle = screen.getByTestId("feature-play-toggle");
    fireEvent.click(toggle);
    fireEvent.focus(toggle);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("data-state", "playing");
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.blur(toggle, { relatedTarget: document.body });
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("keeps a single timer across StrictMode double effects", () => {
    renderSlider(true);
    show(1);
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-write");
  });
});

describe("FeatureSlider reduced motion and missing observer", () => {
  it("never autoplays and disables Play when motion is reduced", () => {
    media = new FakeMedia(true);
    renderSlider();
    show(1);
    advance(30000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    expect(screen.getByTestId("feature-play-toggle")).toBeDisabled();
    fireEvent.click(screen.getByRole("tab", { name: "home.tour.tailor.tab" }));
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("stops on a live change and stays stopped when it is lifted", () => {
    renderSlider();
    show(1);
    act(() => media.set(true));
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    act(() => media.set(false));
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    const toggle = screen.getByTestId("feature-play-toggle");
    expect(toggle).toBeEnabled();
    fireEvent.click(toggle);
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("has no autoplay but keeps manual selection without IntersectionObserver", () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    renderSlider();
    advance(30000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    expect(screen.getByTestId("feature-play-toggle")).toBeDisabled();
    fireEvent.click(screen.getByRole("tab", { name: "home.tour.prepare.tab" }));
    expect(selectedTab()).toHaveAttribute("id", "tab-prepare");
  });
});

describe("FeatureSlider swipe", () => {
  const touch = (x: number, y: number, identifier = 0) =>
    ({ clientX: x, clientY: y, identifier }) as Touch;

  function swipe(dx: number, dy: number, extraFinger = false) {
    const stage = screen.getByTestId("feature-stage");
    const first = touch(200, 200);
    fireEvent.touchStart(stage, { touches: [first], changedTouches: [first] });
    if (extraFinger) {
      const second = touch(10, 10, 1);
      fireEvent.touchStart(stage, {
        touches: [first, second],
        changedTouches: [second],
      });
      fireEvent.touchEnd(stage, { touches: [first], changedTouches: [second] });
    }
    const end = touch(200 + dx, 200 + dy);
    fireEvent.touchEnd(stage, { touches: [], changedTouches: [end] });
  }

  it.each([
    [-49, "tab-track"],
    [-50, "tab-track"],
    [-51, "tab-tailor"],
    [51, "tab-prepare"],
  ])("dx %i selects %s", (dx, expected) => {
    renderSlider();
    swipe(dx, 0);
    expect(selectedTab()).toHaveAttribute("id", expected);
  });

  it("respects the 1.5 direction ratio", () => {
    renderSlider();
    swipe(-90, 60);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    swipe(-91, 60);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("ignores multitouch gestures", () => {
    renderSlider();
    swipe(-120, 0, true);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
  });

  it("ignores a swipe while another finger is down anywhere", () => {
    renderSlider();
    const stage = screen.getByTestId("feature-stage");
    fireEvent.touchStart(stage, {
      touches: [touch(0, 0, 9), touch(200, 200)],
      changedTouches: [touch(200, 200)],
    });
    fireEvent.touchEnd(stage, {
      touches: [touch(0, 0, 9)],
      changedTouches: [touch(100, 200)],
    });
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
  });

  it("ignores a swipe when a second finger taps outside mid-gesture", () => {
    renderSlider();
    const stage = screen.getByTestId("feature-stage");
    fireEvent.touchStart(stage, {
      touches: [touch(200, 200)],
      changedTouches: [touch(200, 200)],
    });
    fireEvent.touchStart(document.body, {
      touches: [touch(200, 200), touch(5, 5, 9)],
      changedTouches: [touch(5, 5, 9)],
    });
    fireEvent.touchEnd(stage, {
      touches: [],
      changedTouches: [touch(90, 200)],
    });
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    swipe(-120, 0);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("resumes autoplay after a gesture even if the outside finger lifts unseen", () => {
    renderSlider();
    show(1);
    const stage = screen.getByTestId("feature-stage");
    fireEvent.touchStart(stage, {
      touches: [touch(0, 0, 9), touch(200, 200)],
      changedTouches: [touch(200, 200)],
    });
    fireEvent.touchEnd(stage, {
      touches: [touch(0, 0, 9)],
      changedTouches: [touch(200, 200)],
    });
    advance(8000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });

  it("ignores a cancelled gesture and a later stray end", () => {
    renderSlider();
    const stage = screen.getByTestId("feature-stage");
    fireEvent.touchStart(stage, {
      touches: [touch(200, 200)],
      changedTouches: [touch(200, 200)],
    });
    fireEvent.touchCancel(stage, { touches: [], changedTouches: [touch(200, 200)] });
    fireEvent.touchEnd(stage, {
      touches: [],
      changedTouches: [touch(0, 200)],
    });
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
  });

  it("stops autoplay after a valid swipe and pauses during touch", () => {
    renderSlider();
    show(1);
    const stage = screen.getByTestId("feature-stage");
    fireEvent.touchStart(stage, {
      touches: [touch(200, 200)],
      changedTouches: [touch(200, 200)],
    });
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-track");
    fireEvent.touchEnd(stage, {
      touches: [],
      changedTouches: [touch(100, 200)],
    });
    advance(20000);
    expect(selectedTab()).toHaveAttribute("id", "tab-tailor");
  });
});

describe("FeatureSlider cleanup", () => {
  it("disconnects the observer and clears timers on unmount", () => {
    const { unmount } = renderSlider();
    show(1);
    unmount();
    expect(observer().disconnected).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    expect(media.listeners.size).toBe(0);
  });
});
