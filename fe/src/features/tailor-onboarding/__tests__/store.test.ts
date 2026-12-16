import { beforeEach, expect, it } from "vitest";
import { isEligibleSignup, onboardingStore } from "../useTailorOnboarding";
import { jobTitle } from "../jobTitle";

beforeEach(() => localStorage.clear());

it("requires a valid signup timestamp at or after the UTC cutoff", () => {
  for (const date of [
    undefined,
    "",
    "2026-02-31T01:00:00Z",
    "2026-12-16",
    "2026-12-16T00:01:00+02:00",
  ])
    expect(isEligibleSignup({ created_at: date })).toBe(false);
  expect(isEligibleSignup({ created_at: "2026-12-16T02:00:00+02:00" })).toBe(
    true,
  );
});

it("recovers from invalid records without sharing data across users", () => {
  const store = onboardingStore("one");
  for (const value of [
    "bad",
    '{"status":"handedOff","step":2}',
    '{"status":"active","step":1,"text":"private"}',
  ]) {
    localStorage.setItem("cursopus-tailor-onboarding:one", value);
    expect(store.read()).toEqual({ status: "active", step: 1 });
  }
  store.selectResume("builder");
  store.createdJob("job");
  store.handOff();
  expect(store.claim("different", "builder")).toBe(false);
  expect(store.claim("job", "different")).toBe(false);
  expect(store.claim("job", "builder")).toBe(true);
  expect(onboardingStore("one").claim("job", "builder")).toBe(false);
  store.markDone();
  expect(store.read()).toEqual({
    status: "done",
    step: 2,
    builderId: "builder",
    jobId: "job",
    autostartUsed: true,
  });
  const other = onboardingStore("two");
  expect(other.read().status).toBe("active");
  other.skip();
  expect(onboardingStore("two").read().status).toBe("skipped");
});

it("uses the first non-empty line within the title limit", () => {
  expect(jobTitle("   \r\n  Engineer  \nResponsibilities")).toBe("Engineer");
  expect(jobTitle("a".repeat(300))).toHaveLength(255);
  expect(jobTitle("\n ")).toBe("");
});
