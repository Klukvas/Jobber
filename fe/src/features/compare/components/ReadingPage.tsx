import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate } from "react-router-dom";
import { HomeNavbar } from "@/features/home/components/HomeNavbar";
import { FooterSection } from "@/features/home/components/FooterSection";
import { useDocumentLanguage } from "@/shared/lib/useDocumentLanguage";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { usePageJsonLd } from "@/shared/lib/usePageJsonLd";
import { authPathFor } from "@/shared/lib/loginReturn";
import { ContentLanguageNotice } from "@/shared/ui/ContentLanguageNotice";
import { buttonVariants } from "@/shared/ui/buttonVariants";
import { useAuthStore } from "@/stores/authStore";
import type { FaqItem } from "../competitors";
import { FaqList } from "./FaqList";

interface ReadingPageProps {
  page: {
    heading: string;
    intro: string;
    metaTitle: string;
    metaDescription: string;
    faq: readonly FaqItem[];
  };
  path: string;
  articleDate?: string;
  children: ReactNode;
  notes: ReactNode;
}

export function ReadingPage({
  page,
  path,
  articleDate,
  children,
  notes,
}: ReadingPageProps) {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  const parent = articleDate
    ? { name: "MCP connector", path: "/docs/mcp" }
    : { name: "Compare", path: "/compare" };
  const crumbs = [{ name: "Cursopus", path: "/" }, parent];
  if (path !== parent.path) crumbs.push({ name: page.heading, path });
  useDocumentLanguage("en");
  usePageMeta({
    title: page.metaTitle,
    description: page.metaDescription,
    ogType: articleDate ? "article" : "website",
  });
  usePageJsonLd(articleDate ? "guide-page-jsonld" : "compare-page-jsonld", [
    {
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((crumb, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: crumb.name,
        item: "https://cursopus.com" + crumb.path,
      })),
    },
    {
      "@type": "FAQPage",
      mainEntity: page.faq.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    },
    ...(articleDate
      ? [
          {
            "@type": "TechArticle",
            headline: page.heading,
            description: page.metaDescription,
            dateModified: articleDate,
            inLanguage: "en",
            url: "https://cursopus.com" + path,
          },
        ]
      : []),
  ]);
  const register = authPathFor("/register", "", path);
  const cta = (
    <Link
      className={buttonVariants({
        size: "lg",
        className: "h-auto min-h-11 max-w-full whitespace-normal py-3",
      })}
      to={signedIn ? (articleDate ? "/app/settings" : "/app/jobs") : register}
    >
      {signedIn
        ? articleDate
          ? "Open connector settings"
          : "Open job tracker"
        : "Create a Cursopus account"}
    </Link>
  );
  return (
    <>
      <div lang={i18n.language}>
        <HomeNavbar
          darkHero
          isAuthenticated={signedIn}
          onLogin={() => navigate(authPathFor("/login", "", path))}
          onRegister={() => navigate(register)}
          onGoPlatform={() => navigate("/app/jobs")}
        />
      </div>
      <main lang="en">
        <header className="bg-gradient-to-b from-slate-950 to-slate-900 px-5 pb-14 pt-28 text-white">
          <div className="mx-auto max-w-4xl">
            <Link
              className="inline-flex min-h-11 items-center font-medium text-lime-300 hover:underline"
              to={path === parent.path ? "/" : parent.path}
            >
              ← {path === parent.path ? "Cursopus" : parent.name}
            </Link>
            <h1 className="mt-3 text-balance text-4xl font-bold tracking-tight sm:text-5xl">
              {page.heading}
            </h1>
            <p className="my-6 max-w-3xl text-lg leading-relaxed text-slate-300">
              {page.intro}
            </p>
            {articleDate ? (
              <p>
                Last checked <time dateTime={articleDate}>{articleDate}</time>
              </p>
            ) : (
              cta
            )}
          </div>
        </header>
        <div className="mx-auto max-w-4xl space-y-10 px-5 py-10 leading-relaxed">
          <ContentLanguageNotice contentLanguage="en" />
          {children}
          <FaqList items={page.faq} />
          {notes}
          {cta}
        </div>
      </main>
      <div lang={i18n.language}>
        <FooterSection />
      </div>
    </>
  );
}
