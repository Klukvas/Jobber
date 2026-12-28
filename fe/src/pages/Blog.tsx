import { useEffect } from "react";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/shared/lib/supportContact";
import { scrollToSection } from "@/shared/lib/scrollToSection";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { getAllPosts } from "@/features/blog/lib/blogLoader";
import { BlogHeader } from "@/features/blog/components/BlogHeader";
import { BlogPostListItem } from "@/features/blog/components/BlogPostListItem";
import { BlogIndexJsonLd } from "@/features/blog/components/BlogIndexJsonLd";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_BODY,
  PUBLIC_H2,
  PUBLIC_INLINE_LINK,
  PUBLIC_READING,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { useLocation } from "react-router-dom";

export default function Blog() {
  const { t, i18n } = useTranslation();
  usePageMeta({
    titleKey: "seo.blog.title",
    descriptionKey: "seo.blog.description",
  });

  const { hash, pathname } = useLocation();
  useEffect(() => {
    if (hash === "#editorial-policy")
      scrollToSection("editorial-policy", { behavior: "auto" });
  }, [hash]);

  const posts = getAllPosts(i18n.language);

  return (
    <PublicPageShell returnPath={pathname}>
      <div className={cn(PUBLIC_READING, "pb-16")}>
        <BlogIndexJsonLd posts={posts} />
        <BlogHeader />
        {posts.length > 0 ? (
          // role="list" because Safari drops list semantics once list-style is none.
          <ol role="list" className="border-b border-[hsl(var(--landing-line-soft))]">
            {posts.map((post) => (
              <BlogPostListItem key={post.slug} post={post} />
            ))}
          </ol>
        ) : (
          <div className="py-20 text-center">
            <FileText className="mx-auto h-12 w-12 text-muted-foreground" />
            <p className="mt-4 text-muted-foreground">{t("blog.noPosts")}</p>
          </div>
        )}
        <section
          id="editorial-policy"
          className="mt-12 scroll-mt-24 border-t pt-8"
        >
          <h2 className={cn(PUBLIC_H2, "mb-3")}>
            {t("blog.editorialPolicy.title")}
          </h2>
          <p className={PUBLIC_BODY}>
            {t("blog.editorialPolicy.body")}{" "}
            <a className={PUBLIC_INLINE_LINK} href={SUPPORT_MAILTO}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>
      </div>
    </PublicPageShell>
  );
}
