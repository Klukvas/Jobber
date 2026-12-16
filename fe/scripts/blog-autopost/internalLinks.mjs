import { marked } from "marked";
import { STATIC_ROUTES } from "../prerenderRoutes.mjs";
import { PRODUCT_PAGES } from "./topics.mjs";

export const SITE_HOST = "cursopus.com";
const allowedPages = new Set([...STATIC_ROUTES, "/register", "/login"]);

function normalizeTarget({ href, raw }) {
  if (!raw.startsWith("[") && !raw.startsWith("<")) {
    while (href && ".,;:!?".includes(href.at(-1))) href = href.slice(0, -1);
  }
  // Preserve bad targets so both validation and content integrity report them.
  if (
    !href.startsWith("/") &&
    !href.toLowerCase().startsWith("https://") &&
    !href.toLowerCase().startsWith("http://")
  )
    return href;
  try {
    const url = new URL(href, `https://${SITE_HOST}`);
    if (url.host !== SITE_HOST && url.host !== `www.${SITE_HOST}`) return href;
    let path = url.pathname;
    while (path.endsWith("/")) path = path.slice(0, -1);
    return path || "/";
  } catch {
    return href;
  }
}

function collectPaths(content, onMedia = () => {}) {
  const paths = new Set();
  marked.walkTokens(marked.lexer(content), (token) => {
    if (token.type === "link") paths.add(normalizeTarget(token));
    if (token.type === "html" || token.type === "image") onMedia(token);
  });
  return [...paths];
}

export function extractInternalPaths(content) {
  return collectPaths(content);
}

export function isAllowedInternalPath(path, lang, posts) {
  return (
    allowedPages.has(path) ||
    posts.some((post) => post.lang === lang && path === `/blog/${post.slug}`)
  );
}

export function linkSuggestions(lang, cluster, posts, linkTo = [], limit = 5) {
  const local = posts.filter((post) => post.lang === lang);
  const preferred = linkTo
    .map((key) => local.find((post) => post.translationKey === key))
    .filter(Boolean);
  const matches = local.filter((post) => post.cluster === cluster);
  return [
    ...new Set([...preferred, ...matches, ...local].map((post) => post.slug)),
  ].slice(0, limit);
}

export function internalLinkErrors(lang, content, posts) {
  const mediaErrors = new Set();
  const paths = collectPaths(content, (token) => {
    if (token.type === "image") {
      mediaErrors.add(
        `${lang}.content: generated posts must not include images`,
      );
    } else {
      const excerpt = token.raw.trim().slice(0, 40);
      mediaErrors.add(
        `${lang}.content must not include raw HTML "${excerpt}": escape < or put it in a code span`,
      );
    }
  });
  const errors = [...mediaErrors];
  let blogCount = 0;
  for (const path of paths) {
    if (isAllowedInternalPath(path, lang, posts)) {
      if (path.startsWith("/blog/")) blogCount++;
      continue;
    }
    const key = posts.find(
      (post) => path === `/blog/${post.slug}`,
    )?.translationKey;
    const translation =
      key &&
      posts.find((post) => post.lang === lang && post.translationKey === key);
    errors.push(
      `${lang}.content has an invalid link "${path}". Use a published ${lang} slug or an allowed ${SITE_HOST} path starting with /.${translation ? ` Use /blog/${translation.slug}.` : ""}`,
    );
  }
  if (blogCount < 2)
    errors.push(
      `${lang}.content needs at least 2 distinct published ${lang} blog links`,
    );
  if (!paths.some((path) => PRODUCT_PAGES.includes(path)))
    errors.push(`${lang}.content needs at least 1 product page link`);
  return errors;
}
