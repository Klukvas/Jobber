import fs from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { readExistingPosts } from "../blog-autopost/existingPosts.mjs";
import {
  extractInternalPaths,
  internalLinkErrors,
  isAllowedInternalPath,
} from "../blog-autopost/internalLinks.mjs";
import { BLOG_DIR } from "../blog-autopost/paths.mjs";
import { loadTopics } from "../blog-autopost/topics.mjs";

const posts = [
  { lang: "en", slug: "first", translationKey: "one" },
  { lang: "ua", slug: "pershyi", translationKey: "one" },
  { lang: "en", slug: "second" },
];
const valid =
  '[one](/blog/first/ "title") [two][ref] https://WWW.CURSOPUS.com/pricing/?!\n\n[ref]: /blog/second?query#section';
const errors = (content) => internalLinkErrors("en", content, posts);

it("walks Markdown links and references, normalizes paths and ignores code", () => {
  expect(errors(valid)).toEqual([]);
  expect(
    extractInternalPaths(
      valid +
        "\n\n<https://cursopus.com/blog/first> https://cursopus.com. `[bad](/oops)`\n\n~~~\nhttps://cursopus.com/oops\n~~~",
    ),
  ).toEqual(["/blog/first", "/blog/second", "/pricing", "/"]);
});

it("counts distinct blog links and real product pages only", () => {
  expect(
    errors("[a](/blog/first) [b](/blog/first/#frag) [c](/pricing)").join(" "),
  ).toContain("2 distinct");
  for (const path of [
    "/",
    "/blog",
    "/privacy",
    "/terms",
    "/refund",
    "/register",
    "/login",
  ]) {
    expect(isAllowedInternalPath(path, "en", posts)).toBe(true);
    expect(errors(`[a](/blog/first) [b](/blog/second) [c](${path})`)).toEqual([
      expect.stringContaining("product page"),
    ]);
  }
});

it.each([
  "/blog/nope",
  "/unknown",
  "blog/first",
  "../pricing",
  "//other.example/path",
  "https://cursopus.com.evil.org/pricing",
])("rejects %s even with enough good links", (target) => {
  expect(errors(`${valid}\n\n[bad](${target})`).join(" ")).toContain(target);
});

it("quotes a trimmed raw HTML token with a correction and a 40-character limit", () => {
  const token = "<div>" + "x".repeat(50) + "</div>";
  expect(errors(valid + "\n\n  " + token)).toEqual([
    `en.content must not include raw HTML "${token.slice(0, 40)}": escape < or put it in a code span`,
  ]);
  expect(errors(valid + '\n\n<a href="/missing">bad</a>').join(" ")).toContain(
    '<a href="/missing">',
  );
  expect(errors(valid + "\n\n`<div>`")).toEqual([]);
});

it.each(["/local.png", "https://other.example/x", "relative.png"])(
  "rejects generated images at %s without treating them as links",
  (target) => {
    const content = valid + `\n\n![image](${target})`;
    expect(errors(content)).toEqual([
      "en.content: generated posts must not include images",
    ]);
    expect(extractInternalPaths(content)).toEqual(extractInternalPaths(valid));
  },
);

it("does not count images toward the blog link quota", () => {
  expect(
    errors("[a](/blog/first) ![b](/blog/second) [c](/pricing)").join(" "),
  ).toContain("2 distinct");
});

it("suggests the right translation", () => {
  expect(errors(valid + "\n\n[bad](/blog/pershyi)").join(" ")).toContain(
    "/blog/first",
  );
});

// Hand-written comparisons have to link the official pages their prices come
// from. Generated posts stay internal-only: internalLinkErrors is unchanged.
const SOURCED_COMPARISONS = new Set(["best-ai-resume-tools-2027"]);

it("resolves all published links and recognizes every cluster without imposing new article quotas", () => {
  const existing = readExistingPosts(BLOG_DIR);
  const { clusters } = loadTopics();
  for (const post of existing) {
    expect(Object.hasOwn(clusters, post.cluster), post.file).toBe(true);
    const raw = fs.readFileSync(
      path.join(BLOG_DIR, post.lang, post.file),
      "utf8",
    );
    for (const target of extractInternalPaths(
      raw.slice(raw.indexOf("\n---", 3) + 4),
    )) {
      // cursopus.com URLs are already normalized to paths, so this is external.
      const isSource =
        SOURCED_COMPARISONS.has(post.translationKey) &&
        target.startsWith("https://");
      if (isSource) continue;
      expect(
        isAllowedInternalPath(target, post.lang, existing),
        post.file + " " + target,
      ).toBe(true);
    }
  }
});
