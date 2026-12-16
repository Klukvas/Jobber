export const BLOG_AUTHOR = {
  "@type": "Organization",
  name: "Cursopus",
  url: "https://cursopus.com",
} as const;

export const EDITORIAL_POLICY_PATH = "/blog#editorial-policy";

const AUTOPOST_SINCE = "2026-11-13";

export function isAutopostedPost(post: { readonly date: string }): boolean {
  return post.date >= AUTOPOST_SINCE;
}
