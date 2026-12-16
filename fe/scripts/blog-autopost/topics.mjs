import path from "node:path";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import { z } from "zod";
import { STATIC_ROUTES } from "../prerenderRoutes.mjs";

const uncounted = ["/", "/blog", "/privacy", "/terms", "/refund"];
export const PRODUCT_PAGES = STATIC_ROUTES.filter(
  (path) => !uncounted.includes(path),
);

const id = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(80);
const hub = z.enum(PRODUCT_PAGES);
const keyword = z.string().trim().min(1);
const topic = z.strictObject({
  translationKey: id,
  cluster: id,
  hub,
  angle: z.string().trim().min(1),
  keywords: z.strictObject({ en: keyword, ua: keyword, ru: keyword }),
  linkTo: z.array(id),
});

export const TopicsSchema = z
  .strictObject({
    clusters: z.record(id, hub),
    queue: z.array(topic),
  })
  .refine(
    ({ queue }) =>
      new Set(queue.map((t) => t.translationKey)).size === queue.length,
    "Duplicate translationKey in topic queue",
  )
  .refine(
    ({ clusters, queue }) =>
      queue.every((t) => Object.hasOwn(clusters, t.cluster)),
    "Unknown topic cluster",
  );

export function loadTopics() {
  return TopicsSchema.parse(
    JSON.parse(
      fs.readFileSync(
        path.join(path.dirname(fileURLToPath(import.meta.url)), "topics.json"),
        "utf8",
      ),
    ),
  );
}

export function pendingTopics(queue, existingPosts) {
  const published = new Set(existingPosts.map((post) => post.translationKey));
  return queue.filter((topic) => !published.has(topic.translationKey));
}

export function nextTopic(queue, existingPosts) {
  return pendingTopics(queue, existingPosts)[0];
}
