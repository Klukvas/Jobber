import { useId } from "react";
import { Link } from "react-router-dom";
import { cn } from "@/shared/lib/utils";
import {
  LANDING_FOCUS,
  PUBLIC_CARD,
} from "@/features/home/lib/publicStyles";
import { postLanguageTag, type BlogPost } from "../lib/blogLoader";

interface RelatedPostsProps {
  heading: string;
  posts: readonly BlogPost[];
}

export function RelatedPosts({ heading, posts }: RelatedPostsProps) {
  const id = useId();
  if (!posts.length) return null;
  return (
    <nav aria-labelledby={id} className="mt-12 border-t pt-8">
      <h2 id={id} className="mb-4 text-balance text-[28px] font-semibold leading-[1.2] tracking-[-0.015em]">
        {heading}
      </h2>
      <ul className="space-y-3">
        {posts.map((post) => (
          <li
            key={post.slug}
            lang={postLanguageTag(post)}
            className={cn(
              PUBLIC_CARD,
              "relative transition-colors hover:border-foreground/20",
            )}
          >
            <Link
              className={cn(
                "flex min-h-11 items-center rounded-[14px] px-5 py-3 font-medium text-foreground",
                "hover:underline hover:underline-offset-2",
                "after:absolute after:inset-0 after:content-['']",
                LANDING_FOCUS,
              )}
              to={`/blog/${post.slug}`}
            >
              {post.title}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
