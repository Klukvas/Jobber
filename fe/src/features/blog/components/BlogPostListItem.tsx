import { Link } from "react-router-dom";
import { useDateLocale } from "@/shared/lib/dateFnsLocale";
import { formatPostDate } from "../lib/formatPostDate";
import type { BlogPost } from "../lib/blogLoader";
import { cn } from "@/shared/lib/utils";
import { LANDING_FOCUS } from "@/features/home/lib/publicStyles";

interface BlogPostListItemProps {
  readonly post: BlogPost;
}

/**
 * One row of the blog index: title, a two-line excerpt and the date, set as
 * a flat list at reading width rather than a stack of cards.
 *
 * One link per row. The title link covers the whole row through a
 * pseudo-element stretched to the `<li>`, so the target area is the row while
 * the accessibility tree holds a single link named by the post's title. An
 * earlier version laid a second, empty `<a>` over each card instead — one
 * anonymous link per post.
 */
export function BlogPostListItem({ post }: BlogPostListItemProps) {
  // The shared map, not a local two-way branch: the local one knew about
  // Ukrainian and English only, so every Russian post was dated in English.
  const dateLocale = useDateLocale();

  return (
    <li className="group relative border-t border-[hsl(var(--landing-line-soft))] py-6">
      <article>
        <h2 className="text-xl font-semibold tracking-tight">
          <Link
            to={`/blog/${post.slug}`}
            // `after:` makes the row clickable: an absolutely positioned box on
            // the link, stretched to the nearest positioned ancestor — the <li>.
            className={cn(
              "rounded after:absolute after:inset-0 after:content-[''] group-hover:underline group-hover:underline-offset-2",
              LANDING_FOCUS,
            )}
          >
            {post.title}
          </Link>
        </h2>
        <p className="mt-2 line-clamp-2 leading-relaxed text-[hsl(var(--landing-ink-secondary))]">
          {post.description}
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          <time dateTime={post.date}>
            {formatPostDate(post.date, dateLocale)}
          </time>
        </p>
      </article>
    </li>
  );
}
