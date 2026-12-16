import { BLOG_LANGS } from "./existingPosts.mjs";
import { SITE_HOST, linkSuggestions } from "./internalLinks.mjs";
import { loadTopics, nextTopic, PRODUCT_PAGES } from "./topics.mjs";

/**
 * The product's public name: the "# " heading of llms.txt, so a rebrand on the
 * site reaches the posts without touching this code.
 */
export function productNameFrom(productFacts) {
  const name = productFacts.match(/^#\s+(.+?)\s*$/m)?.[1];
  if (!name)
    throw new Error('llms.txt must start with a "# <product name>" heading');
  return name;
}

/**
 * The editorial brief the scheduled Claude routine reads before writing.
 * Product facts come from `public/llms.txt` so the posts describe the product
 * the way the site itself does, and follow it as it changes.
 */
export function buildEditorialBrief(productFacts) {
  const productName = productNameFrom(productFacts);
  return `You write articles for the blog of ${productName} (https://${SITE_HOST}), a job search tool that tailors your resume to each job, lets you review every suggested edit against its source lines, and tracks your applications. Readers are job seekers, many of them in IT and in Ukraine or other Russian- and Ukrainian-speaking markets, others applying internationally.

What the product is and does (this is the whole truth about it; never claim features, prices or limits beyond it):
<product_facts>
${productFacts.trim()}
</product_facts>

Each article you write must:
- Teach something concrete and useful about job searching: practical steps, examples, templates, checklists or numbers a reader can act on today. Advice comes first; it is not an advert.
- Mention ${productName} at most a couple of times where it genuinely helps, and end with one short italic call to action that links to a relevant ${SITE_HOST} page from the product facts.
- Be 900-1400 words per language, in markdown: start with a single "# " heading equal to the title, use "##" sections, lists and an occasional table where they help scanning.
- Be written natively in each language, not translated word for word: English (en), Ukrainian (ua) and Russian (ru). Adapt examples to the reader where it matters (for example Djinni and DOU for the Ukrainian IT market, LinkedIn for international roles).
- Do not describe how Djinni, DOU, LinkedIn or any other platform works (features, limits, messaging rules, algorithms); describe only what the reader writes or does.
- Never invent statistics, studies, quotes, people or company policies. If you give a figure, make it a clearly labelled rule of thumb.
- Write in the second person and never claim personal experience. Include at least one worked example, such as a before/after resume line.
- Question-style H2s and a short closing Q&A are welcome. Do not add FAQ schema.
- In each language, link at least 2 distinct published blog posts in that language (/blog/<slug>) and at least 1 product page from this list: ${PRODUCT_PAGES.join(", ")}.
- Use root-relative paths starting with / or absolute URLs. Use varied descriptive anchors, never the target page’s head term verbatim. Link to each product page at most once, including the CTA.
- Contain no links other than ${SITE_HOST} pages, and no raw HTML.
- Do not include images.

Metadata rules:
- title: at most 60 characters with the keyword near the start; description: 120–155 characters, a search-snippet summary. Neither may contain straight double quotes or backslashes; use «» in Ukrainian and Russian and “” or ’ in English.
- slug: lowercase latin words joined by hyphens, unique per language. English slugs are short English phrases; Ukrainian and Russian slugs are transliterations of their own titles (for example "yak-napysaty-suprovodniy-lyst", "kak-napisat-soprovoditelnoe-pismo").
- translationKey: the queued key or, when the queue is empty, a short lowercase hyphenated id for the article, shared by all three languages.
- tags: 3-5 short tags in the post's own language.`;
}

function describeExistingArticles(existingPosts) {
  // Map.groupBy needs Node 21; CI runs Node 20.
  const groups = existingPosts.reduce((acc, post) => {
    const key = post.translationKey ?? `${post.lang}:${post.slug}`;
    return new Map(acc).set(key, [...(acc.get(key) ?? []), post]);
  }, new Map());
  return [...groups.entries()]
    .map(([key, posts]) => {
      const titles = posts
        .map((post) => `[${post.lang}] /blog/${post.slug} — ${post.title}`)
        .join(" / ");
      const tags = [...new Set(posts.flatMap((post) => post.tags))].join(", ");
      return `- ${key} (${posts[0].date}, ${posts[0].cluster ?? "unclassified"}): ${titles} — tags: ${tags}`;
    })
    .join("\n");
}

function describeNextTopic(topic, posts, clusters) {
  if (!topic) {
    return `The queue is empty. Choose a specific question of 4+ words about a situation, role or tool that no listed article covers. Avoid head terms like “networking” or “how to write a cover letter”. Declare a cluster and link a product page in each language.
Clusters and recommended hubs:
${Object.entries(clusters)
  .map(([id, hub]) => `- ${id}: ${hub}`)
  .join("\n")}`;
  }
  const suggestions = BLOG_LANGS.map((lang) => {
    const slugs = linkSuggestions(
      lang,
      topic.cluster,
      posts,
      topic.linkTo,
      Math.max(2, topic.linkTo.length),
    );
    return `- ${lang}: ${topic.keywords[lang]} — suggested links: ${slugs.map((slug) => `/blog/${slug}`).join(", ")}`;
  });
  return `Next topic
translationKey: ${topic.translationKey}
cluster: ${topic.cluster}
Angle: ${topic.angle}
Recommended hub: ${topic.hub}
Use each language’s keyword to shape its title and slug:
${suggestions.join("\n")}`;
}

export function buildTopicRequest({
  existingPosts,
  date,
  topics = loadTopics(),
}) {
  const topic = nextTopic(topics.queue, existingPosts);
  return `Today is ${date}. Write the next article for the blog.

${describeNextTopic(topic, existingPosts, topics.clusters)}

Articles already published (key, date, cluster, localized slugs and titles, tags). Do not reuse a published slug or translationKey.
${describeExistingArticles(existingPosts)}`;
}

/** The file publish.mjs expects, so the article can be validated before it is written. */
export function describeArticleFile() {
  return `Save the article as a JSON file of exactly this shape (no other keys):
{
  "translationKey": "...",
  "cluster": "...",
  "en": { "title": "...", "slug": "...", "description": "...", "tags": ["..."], "content": "# Title\\n\\n..." },
  "ua": { ...same fields... },
  "ru": { ...same fields... }
}
"content" is the full markdown body starting with the "# " heading, without frontmatter.`;
}
