import { expect, it } from "vitest";
import type { BlogPost } from "./blogLoader";
import { getRelatedPosts, getFeaturedPosts } from "./relatedPosts";

function post(slug: string, fields: Partial<BlogPost> = {}): BlogPost {
  return {
    slug,
    title: slug,
    lang: "en",
    content: "",
    description: "",
    date: "2025-01-01",
    tags: [],
    ...fields,
  };
}

it("excludes self, translations and other languages, then ranks by cluster, tag count, date and slug", () => {
  const source = post("original", {
    translationKey: "source",
    cluster: "tracking",
    tags: ["work", "jobs"],
  });
  const candidates = [
    source,
    post("copy", { translationKey: "source" }),
    post("another", { lang: "ua" }),
    post("other", { tags: ["work", "jobs"] }),
    post("same", { cluster: "tracking" }),
    post("single", { cluster: "tracking", tags: ["jobs"] }),
    post("both", { cluster: "tracking", tags: ["work", "jobs"] }),
  ];
  expect(getRelatedPosts(source, candidates).map((p) => p.slug)).toEqual([
    "both",
    "single",
    "same",
  ]);
  expect(getRelatedPosts(source, candidates, 10).map((p) => p.slug)).toEqual([
    "both",
    "single",
    "same",
    "other",
  ]);
});

it("uses the newest posts with deterministic ties when metadata is missing", () => {
  const posts = [post("b"), post("c", { date: "2026-01-01" }), post("a")];
  expect(getRelatedPosts(post("source"), posts).map((p) => p.slug)).toEqual([
    "c",
    "a",
    "b",
  ]);
});

it("prefers local matches, skips duplicate translations and fills gaps with English then recent posts", () => {
  const local = [
    post("new", { lang: "ua" }),
    post("match", { lang: "ua", cluster: "resumes", translationKey: "same" }),
  ];
  const english = [
    post("copy", { cluster: "resumes", translationKey: "same" }),
    post("english", { cluster: "resumes" }),
  ];
  expect(
    getFeaturedPosts(["resumes"], local, english).map((p) => p.slug),
  ).toEqual(["match", "english", "new"]);
});
