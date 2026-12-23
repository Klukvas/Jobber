import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import i18n from "@/shared/lib/i18n";
import BlogPost from "@/pages/BlogPost";
import { getAllPosts, postLanguageTag } from "../../lib/blogLoader";

vi.mock("@/features/home/components/HomeNavbar", () => ({
  HomeNavbar: () => null,
}));
vi.mock("@/features/home/components/LandingNavbar", () => ({
  LandingNavbar: () => <nav data-testid="home-navbar" />,
}));
vi.mock("@/features/home/components/FooterSection", () => ({
  FooterSection: () => null,
}));
vi.mock("@/stores/authStore", () => ({ useAuthStore: () => false }));
vi.mock("../BlogArticle", () => ({ BlogArticle: () => null }));

it("renders a localized byline and three same-language links on every article route", () => {
  for (const lang of ["en", "ua", "ru"]) {
    const posts = getAllPosts(lang);
    for (const post of posts) {
      const t = i18n.getFixedT(postLanguageTag(post));
      const html = renderToStaticMarkup(
        <MemoryRouter initialEntries={[`/blog/${post.slug}`]}>
          <Routes>
            <Route path="/blog/:slug" element={<BlogPost />} />
          </Routes>
        </MemoryRouter>,
      );
      const doc = new DOMParser().parseFromString(html, "text/html");
      const byline = doc.querySelector(
        'a[href="/blog#editorial-policy"]',
      )?.parentElement;
      const disclosure =
        post.date >= "2026-11-13" ? t("blog.aiDisclosure") + " " : "";
      expect(byline?.textContent, post.slug).toBe(
        `${t("blog.byline", { name: "Cursopus" })} · ${disclosure}${t("blog.howWeWrite")} →`,
      );
      const nav = doc.querySelector("main nav[aria-labelledby]");
      expect(nav?.querySelector("h2")?.textContent).toBe(t("blog.related"));
      const links = Array.from(nav?.querySelectorAll("a") ?? [], (a) =>
        a.getAttribute("href"),
      );
      expect(new Set(links).size, post.slug).toBe(3);
      for (const link of links) {
        expect(
          posts.some(
            (candidate) =>
              candidate.slug !== post.slug &&
              link === `/blog/${candidate.slug}`,
          ),
          post.slug,
        ).toBe(true);
      }
    }
  }
});
