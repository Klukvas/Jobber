import { expect, it } from "vitest";
import { STATIC_ROUTES } from "../prerenderRoutes.mjs";
import { readExistingPosts } from "../blog-autopost/existingPosts.mjs";
import { BLOG_DIR } from "../blog-autopost/paths.mjs";
import { buildTopicRequest } from "../blog-autopost/prompt.mjs";
import {
  loadTopics,
  pendingTopics,
  PRODUCT_PAGES,
  TopicsSchema,
} from "../blog-autopost/topics.mjs";

const topics = loadTopics();
const posts = readExistingPosts(BLOG_DIR);
const englishKeys = posts
  .filter((post) => post.lang === "en")
  .map((post) => post.translationKey);

it("uses unique keys, counted hubs and published English link suggestions", () => {
  for (const path of PRODUCT_PAGES) expect(STATIC_ROUTES).toContain(path);
  for (const path of Object.values(topics.clusters))
    expect(PRODUCT_PAGES).toContain(path);
  for (const topic of topics.queue) {
    expect(PRODUCT_PAGES).toContain(topic.hub);
    for (const key of topic.linkTo) expect(englishKeys).toContain(key);
  }
  expect(new Set(topics.queue.map((t) => t.translationKey)).size).toBe(
    topics.queue.length,
  );
});

const example = {
  translationKey: "example",
  cluster: "tracking",
  hub: "/features/applications",
  angle: "A distinct example",
  keywords: { en: "one", ua: "два", ru: "три" },
  linkTo: ["organize-job-search", "track-applications"],
};
const queue = [
  { ...example, translationKey: "track-applications" },
  example,
  { ...example, translationKey: "later" },
];
const brief = (existingPosts) =>
  buildTopicRequest({
    existingPosts,
    topics: { ...topics, queue },
    date: "2026-12-17",
  });

it("rejects duplicate keys and invalid hubs", () => {
  expect(
    TopicsSchema.safeParse({ ...topics, queue: [example, example] }).success,
  ).toBe(false);
  expect(
    TopicsSchema.safeParse({
      ...topics,
      queue: [{ ...example, hub: "/privacy" }],
    }).success,
  ).toBe(false);
});

it("requests only the first pending topic with local suggestions and a cluster fallback", () => {
  const fixture = posts.filter(
    (post) =>
      post.lang !== "ru" || post.translationKey !== "organize-job-search",
  );
  expect(pendingTopics(queue, fixture)).toEqual(queue.slice(1));
  const section = brief(fixture).split("Articles already published")[0];
  expect(section).toContain("Next topic");
  expect(section).toContain(example.angle);
  expect(section).toContain(example.hub);
  expect(section).not.toContain("later");
  for (const [lang, word] of Object.entries(example.keywords)) {
    const line = section
      .split("\n")
      .find((line) => line.startsWith(`- ${lang}: ${word}`));
    const links = line
      .split("/blog/")
      .slice(1)
      .map((s) => s.split(",")[0]);
    expect(links).toHaveLength(2);
    for (const slug of links)
      expect(fixture).toContainEqual(
        expect.objectContaining({ lang, slug, cluster: "tracking" }),
      );
  }
});

it("falls back when every queued key is published", () => {
  const text = brief([
    ...posts,
    ...queue
      .slice(1)
      .map((t) => ({ ...posts[0], translationKey: t.translationKey })),
  ]);
  expect(text).toContain("queue is empty");
  expect(text).toContain("4+ words");
  expect(text).not.toMatch(/Next topic|widen the blog/);
});
