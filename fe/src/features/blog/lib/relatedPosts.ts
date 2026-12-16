import type { BlogPost } from "./blogLoader";

function newestFirst(a: BlogPost, b: BlogPost) {
  return b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug);
}

export function getRelatedPosts(
  post: BlogPost,
  posts: readonly BlogPost[],
  limit = 3,
) {
  const tags = new Set(post.tags);
  return posts
    .filter(
      (candidate) =>
        candidate.lang === post.lang &&
        candidate.slug !== post.slug &&
        (!post.translationKey ||
          candidate.translationKey !== post.translationKey),
    )
    .map((candidate) => ({
      candidate,
      cluster: Number(
        Boolean(post.cluster && candidate.cluster === post.cluster),
      ),
      shared: [...new Set(candidate.tags)].filter((tag) => tags.has(tag))
        .length,
    }))
    .sort(
      (a, b) =>
        b.cluster - a.cluster ||
        b.shared - a.shared ||
        newestFirst(a.candidate, b.candidate),
    )
    .slice(0, limit)
    .map((item) => item.candidate);
}

export function getFeaturedPosts(
  clusters: readonly string[],
  local: readonly BlogPost[],
  english: readonly BlogPost[],
) {
  const matches = (post: BlogPost) =>
    post.cluster && clusters.includes(post.cluster);
  const localPosts = [...local].sort(newestFirst);
  const englishPosts = [...english].sort(newestFirst);
  const selected = new Map<string, BlogPost>();
  // Prefer a local translation, then English coverage, then recent reading.
  for (const post of [
    ...localPosts.filter(matches),
    ...englishPosts.filter(matches),
    ...localPosts,
    ...englishPosts,
  ]) {
    const key = post.translationKey ?? post.slug;
    if (!selected.has(key)) selected.set(key, post);
    if (selected.size === 3) break;
  }
  return [...selected.values()];
}
