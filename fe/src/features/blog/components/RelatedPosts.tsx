import { useId } from "react";
import { Link } from "react-router-dom";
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
      <h2 id={id} className="mb-3 text-xl font-bold">
        {heading}
      </h2>
      <ul>
        {posts.map((post) => (
          <li key={post.slug} lang={postLanguageTag(post)}>
            <Link
              className="inline-flex min-h-11 items-center font-medium text-primary-ink hover:underline"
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
