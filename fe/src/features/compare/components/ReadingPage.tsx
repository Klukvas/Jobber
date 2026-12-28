import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  LANDING_FOCUS,
  PUBLIC_CTA,
  PUBLIC_H1,
  PUBLIC_HERO,
  PUBLIC_INLINE_LINK,
  PUBLIC_LEAD,
  PUBLIC_WIDE_READING,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { useDocumentLanguage } from "@/shared/lib/useDocumentLanguage";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { usePageJsonLd } from "@/shared/lib/usePageJsonLd";
import { authBackgroundState } from "@/features/auth/authBackground";
import { authPathFor } from "@/shared/lib/loginReturn";
import { ContentLanguageNotice } from "@/shared/ui/ContentLanguageNotice";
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
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  const location = useLocation();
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
      className={cn(
        PUBLIC_CTA,
        LANDING_FOCUS,
        "inline-flex h-auto max-w-full items-center justify-center whitespace-normal py-3 text-center",
      )}
      to={signedIn ? (articleDate ? "/app/settings" : "/app/jobs") : register}
      state={signedIn ? undefined : authBackgroundState(location)}
    >
      {signedIn
        ? articleDate
          ? "Open connector settings"
          : "Open job tracker"
        : "Create a Cursopus account"}
    </Link>
  );
  return (
    <PublicPageShell contentLang="en" returnPath={path}>
      <header className={cn(PUBLIC_WIDE_READING, PUBLIC_HERO)}>
        <Link
          className={cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center")}
          to={path === parent.path ? "/" : parent.path}
        >
          ← {path === parent.path ? "Cursopus" : parent.name}
        </Link>
        <h1 className={cn(PUBLIC_H1, "mt-3 break-words")}>{page.heading}</h1>
        <p className={cn(PUBLIC_LEAD, "my-6 max-w-3xl")}>{page.intro}</p>
        {articleDate ? (
          <p className="text-muted-foreground">
            Last checked <time dateTime={articleDate}>{articleDate}</time>
          </p>
        ) : (
          cta
        )}
      </header>
      <div
        className={cn(PUBLIC_WIDE_READING, "space-y-10 pb-16 leading-relaxed")}
      >
        <ContentLanguageNotice contentLanguage="en" />
        {children}
        <FaqList items={page.faq} />
        {notes}
        {cta}
      </div>
    </PublicPageShell>
  );
}
