import { afterEach, expect, it, vi } from "vitest";
import { saveLoginEmail, takeLoginEmail } from "../loginPrefill";

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

it("stores only the email and removes it on the first read", () => {
  const email = "reader@example.org";
  saveLoginEmail(email);
  expect(sessionStorage.length).toBe(1);
  expect(JSON.parse(sessionStorage.getItem(sessionStorage.key(0)!)!)).toEqual({ email });
  expect(takeLoginEmail()).toBe(email);
  expect(sessionStorage.length).toBe(0);
  expect(takeLoginEmail()).toBeUndefined();
});

it("discards unreadable prefill data", () => {
  saveLoginEmail("reader@example.org");
  sessionStorage.setItem(sessionStorage.key(0)!, "{");
  expect(takeLoginEmail()).toBeUndefined();
  expect(sessionStorage.length).toBe(0);
});

it.each([
  "not-an-email",
  `${"a".repeat(243)}@example.org`,
  42,
])("discards invalid stored email %s on read", (email) => {
  saveLoginEmail("reader@example.org");
  sessionStorage.setItem(sessionStorage.key(0)!, JSON.stringify({ email }));
  expect(takeLoginEmail()).toBeUndefined();
  expect(sessionStorage.length).toBe(0);
});

it("accepts a valid email at the 254-character limit", () => {
  const email = `${"a".repeat(242)}@example.org`;
  saveLoginEmail(email);
  expect(takeLoginEmail()).toBe(email);
});

it("does not block sign-in when storage is unavailable", () => {
  vi.stubGlobal("sessionStorage", undefined);
  saveLoginEmail("reader@example.org");
  expect(takeLoginEmail()).toBeUndefined();
});
