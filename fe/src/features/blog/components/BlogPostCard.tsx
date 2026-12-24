import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Calendar, ArrowRight } from "lucide-react";
import { useDateLocale } from "@/shared/lib/dateFnsLocale";
import { formatPostDate } from "../lib/formatPostDate";
import type { BlogPost } from "../lib/blogLoader";
import { cn } from "@/shared/lib/utils";
import {
  LANDING_FOCUS,
  PUBLIC_CARD,
} from "@/features/home/lib/publicStyles";

interface BlogPostCardProps {
  readonly post: BlogPost;
}

/**
 * One card, one link.
 *
 * The whole card is clickable, and it used to get there by laying a second
 * `<a>` over it — an empty one, so it had no accessible name, and there were
 * as many of them on `/blog` as there were posts. Every one duplicated the
 * title link right above it and announced itself as nothing at all.
 *
 * The title link covers the card instead, through a pseudo-element stretched
 * to the card's own bounds. Same target area, one destination, and the only
 * thing in the accessibility tree is the link that carries the post's title.
 */
export function BlogPostCard({ post }: BlogPostCardProps) {
  const { t } = useTranslation();
  // The shared map, not a local two-way branch: the local one knew about
  // Ukrainian and English only, so every Russian post was dated in English.
  const dateLocale = useDateLocale();
  const formattedDate = formatPostDate(post.date, dateLocale);

  return (
    <article
      className={cn(
        PUBLIC_CARD,
        "group relative overflow-hidden transition-colors hover:border-foreground/20",
      )}
    >
      <div className="p-5 max-[400px]:p-4">
        <h2 className="text-xl font-semibold tracking-tight">
          <Link
            to={`/blog/${post.slug}`}
            // `after:` is what makes the card clickable: an absolutely
            // positioned box on the link, stretched to the nearest positioned
            // ancestor — the <article> above.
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
        <div className="mt-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-muted-foreground">
              <Calendar className="h-3.5 w-3.5" />
              {formattedDate}
            </span>
            {post.tags.length > 0 && (
              <div className="hidden sm:flex items-center gap-1.5">
                {post.tags.slice(0, 2).map((tag) => (
                  <span
                    key={tag}
                    className="relative z-10 rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
          <span className="flex items-center gap-1 max-sm:hidden text-sm font-medium text-foreground opacity-0 transition-opacity group-hover:opacity-100">
            {t("blog.readMore")}
            <ArrowRight className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>
    </article>
  );
}
