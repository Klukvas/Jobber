import { describe, expect, it } from "vitest";
import {
  SLIDE_IDS,
  nextSlide,
  shouldAutoplay,
  swipeDirection,
  type AutoplayState,
} from "../sliderLogic";

const eligible: AutoplayState = {
  visibleRatio: 0.6,
  documentVisible: true,
  observerAvailable: true,
  reducedMotion: false,
  stopped: false,
  hovered: false,
  focused: false,
  touched: false,
};

describe("nextSlide", () => {
  it("wraps forward from the last slide", () => {
    expect(nextSlide("prepare", 1)).toBe("track");
  });
  it("wraps backward from the first slide", () => {
    expect(nextSlide("track", -1)).toBe("prepare");
  });
  it("walks the permanent order", () => {
    expect(SLIDE_IDS.map((id) => nextSlide(id, 1))).toEqual([
      "tailor",
      "write",
      "prepare",
      "track",
    ]);
  });
});

describe("swipeDirection", () => {
  it.each([
    [-49, 0, 0],
    [-50, 0, 0],
    [-51, 0, 1],
    [49, 0, 0],
    [50, 0, 0],
    [51, 0, -1],
  ])("dx %i with no vertical travel gives %i", (dx, dy, expected) => {
    expect(swipeDirection(dx, dy)).toBe(expected);
  });

  it("ignores a gesture at exactly the 1.5 ratio", () => {
    expect(swipeDirection(-90, 60)).toBe(0);
  });
  it("accepts a gesture just over the 1.5 ratio", () => {
    expect(swipeDirection(-91, 60)).toBe(1);
  });
  it("ignores mostly vertical gestures", () => {
    expect(swipeDirection(-80, 120)).toBe(0);
  });
});

describe("shouldAutoplay", () => {
  it("is off just under 60% visibility and on at 60%", () => {
    expect(shouldAutoplay({ ...eligible, visibleRatio: 0.5999 })).toBe(false);
    expect(shouldAutoplay({ ...eligible, visibleRatio: 0.6 })).toBe(true);
  });

  it.each([
    ["hidden document", { documentVisible: false }],
    ["no observer", { observerAvailable: false }],
    ["reduced motion", { reducedMotion: true }],
    ["manual stop", { stopped: true }],
    ["hover", { hovered: true }],
    ["focus", { focused: true }],
    ["touch", { touched: true }],
  ])("is off for %s", (_name, patch) => {
    expect(shouldAutoplay({ ...eligible, ...patch })).toBe(false);
  });
});
