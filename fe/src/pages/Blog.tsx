import { useEffect } from "react";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/shared/lib/supportContact";
import { scrollToSection } from "@/shared/lib/scrollToSection";
import { useTranslation } from "react-i18next";
import { FileText } from "lucide-react";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { authPathFor } from "@/shared/lib/loginReturn";
import { getAllPosts } from "@/features/blog/lib/blogLoader";
import { BlogHeader } from "@/features/blog/components/BlogHeader";
import { BlogPostCard } from "@/features/blog/components/BlogPostCard";
import { BlogIndexJsonLd } from "@/features/blog/components/BlogIndexJsonLd";
import { HomeNavbar } from "@/features/home/components/HomeNavbar";
import { FooterSection } from "@/features/home/components/FooterSection";
import { useAuthStore } from "@/stores/authStore";
import { useLocation, useNavigate } from "react-router-dom";

export default function Blog() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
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
    <div className="flex min-h-screen flex-col">
      <HomeNavbar
        isAuthenticated={isAuthenticated}
        onLogin={() => navigate(authPathFor("/login", "", pathname))}
        onRegister={() => navigate(authPathFor("/register", "", pathname))}
        onGoPlatform={() => navigate("/app/jobs")}
      />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-24 pb-16">
        <BlogIndexJsonLd posts={posts} />
        <BlogHeader />
        {posts.length > 0 ? (
          <div className="space-y-6">
            {posts.map((post) => (
              <BlogPostCard key={post.slug} post={post} />
            ))}
          </div>
        ) : (
          <div className="py-20 text-center">
            <FileText className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <p className="mt-4 text-muted-foreground">{t("blog.noPosts")}</p>
          </div>
        )}
        <section id="editorial-policy" className="mt-12 border-t pt-8">
          <h2 className="mb-3 text-xl font-bold">
            {t("blog.editorialPolicy.title")}
          </h2>
          <p className="leading-relaxed text-muted-foreground">
            {t("blog.editorialPolicy.body")}{" "}
            <a className="text-primary-ink underline" href={SUPPORT_MAILTO}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>
      </main>
      <FooterSection />
    </div>
  );
}
