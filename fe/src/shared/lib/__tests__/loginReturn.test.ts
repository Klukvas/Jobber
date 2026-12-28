import { COMPETITORS } from "@/features/compare/competitors";
import { GUIDES } from "@/features/guides/guides";
import { describe, expect, it } from "vitest";
import { authPathFor, loginPathFor, readAuthCloseReturn, readReturnTo } from "@/shared/lib/loginReturn";

describe("loginReturn", () => {
  it("round-trips an in-app path with its query", () => {
    const path = loginPathFor("/app/jobs?view=board");
    expect(path).toBe("/login?next=%2Fapp%2Fjobs%3Fview%3Dboard");
    expect(readReturnTo(path.slice("/login".length))).toBe(
      "/app/jobs?view=board",
    );
  });

  it.each([
    ...[
      "/compare",
      ...COMPETITORS.map((c) => "/compare/" + c.slug),
      ...GUIDES.map((g) => "/guides/" + g.slug),
    ].flatMap((path) => [path, path + "/"]),
    "/pricing",
    "/docs/mcp",
    "/pricing/?ref=home",
    "/docs/mcp?ref=pricing",
    "/features/resume-tailoring",
    "/features/resume-tailoring/",
    "/blog",
    "/blog/",
    "/blog?ref=home",
    "/blog/some-slug",
    "/blog/some-slug/?ref=home",
    "/blog/" + "a".repeat(120),
  ])("preserves %s when closing authentication", (destination) => {
    const url = authPathFor("/register", "", destination);
    expect(
      readAuthCloseReturn(new URL(url, "https://cursopus.local").search),
    ).toBe(destination);
  });

  it.each(["/terms", "/privacy", "/refund"])("returns to the legal page %s when closing", (path) => {
    expect(readAuthCloseReturn("?returnTo=" + encodeURIComponent(path))).toBe(path);
    expect(authPathFor("/login", "", path)).toBe("/login?returnTo=" + encodeURIComponent(path));
  });

  it("keeps the post-login destination independent of a legal close page", () => {
    const url = authPathFor("/login", "?next=%2Fapp%2Fjobs", "/terms");
    expect(readReturnTo(url.slice(url.indexOf("?")))).toBe("/app/jobs");
    expect(readReturnTo("?returnTo=%2Fterms")).toBeNull();
  });

  it.each([
    "/terms/../x",
    "/x/../terms",
    "//terms",
    "/termsX",
    "/terms/",
    "/terms?x",
    "/terms#x",
    "/Terms",
    "/%74erms",
    "/terms%2F",
    "/terms%3Fx",
    "%2Fterms",
    "/privacy/extra",
    "/refunds",
    "/refund/%2e%2e/app",
  ])("rejects the legal-page lookalike %s", (path) => {
    expect(readAuthCloseReturn("?returnTo=" + encodeURIComponent(path))).toBe("/");
    expect(authPathFor("/login", "", path)).toBe("/login");
  });

  it("returns only the blog pathname and search", () => {
    const destination = "/blog/some-slug?ref=home#section";
    expect(readAuthCloseReturn("?returnTo=" + encodeURIComponent(destination))).toBe("/blog/some-slug?ref=home");
  });

  it.each([
    "/blog/%2e%2e/app",
    "/blog/x/../../app",
    "/blog/%2e%2e/pricing",
    "/blog/x/../some-slug",
    "/blog//some-slug",
    "/blog/some\nslug",
    "/\\evil",
    "//evil",
    "/blog/Uppercase",
    "/blog/" + "a".repeat(121),
    "/s/token",
    "/compare/unknown",
    "/guides",
    "/guides/unknown",
    "/pricing/plans",
    "/docs/mcp-extra",
  ])("rejects unlisted close destination %s", (path) => {
    expect(authPathFor("/login", "", path)).toBe("/login");
  });

  it("drops anything that is not an in-app path", () => {
    for (const unsafe of [
      "https://evil.example",
      "//evil.example/app",
      "/apple",
      "/",
      "",
      null,
    ]) {
      expect(loginPathFor(unsafe)).toBe("/login");
    }
    expect(readReturnTo("?next=https%3A%2F%2Fevil.example")).toBeNull();
    expect(readReturnTo("?next=%2F%2Fevil.example%2Fapp")).toBeNull();
    expect(readReturnTo("")).toBeNull();
  });
});

it("preserves next and independent close context through every auth screen", () => {
  let url = "/login?next=%2Fapp%2Fanalytics%3Fview%3Dall&returnTo=%2Ffeatures%2Fresume-builder%23faq";
  for (const path of ["/register", "/forgot-password", "/login"] as const) {
    url = authPathFor(path, url.slice(url.indexOf("?")));
    expect(readReturnTo(url.slice(url.indexOf("?")))).toBe("/app/analytics?view=all");
    expect(readAuthCloseReturn(url.slice(url.indexOf("?")))).toBe("/features/resume-builder#faq");
  }
});

it("rejects escaped, external and normalized traversal destinations", () => {
  for (const value of ["//evil.test", "https://evil.test", "/app/../../evil", "/app/%2e%2e/evil", "/app/\\evil", "/app/\n/evil"]) {
    expect(readReturnTo(`?next=${encodeURIComponent(value)}`)).toBeNull();
    expect(readAuthCloseReturn(`?returnTo=${encodeURIComponent(value)}`)).toBe("/");
  }
  expect(authPathFor("/register", "?returnTo=%2Flogin")).toBe("/register");
});
