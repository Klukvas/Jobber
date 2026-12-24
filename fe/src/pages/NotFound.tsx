import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_CTA,
  PUBLIC_H1,
  PUBLIC_HERO,
  PUBLIC_READING,
  PUBLIC_SECONDARY_CTA,
  PUBLIC_H3_FEATURE,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { usePageMeta } from "@/shared/lib/usePageMeta";

const SECONDARY_LINK = cn(
  PUBLIC_SECONDARY_CTA,
  "inline-flex items-center justify-center",
);

export default function NotFound() {
  const { t } = useTranslation();
  usePageMeta({ title: `404 — Cursopus`, noindex: true });

  return (
    <PublicPageShell returnPath="/">
      <div
        className={cn(
          PUBLIC_READING,
          PUBLIC_HERO,
          "flex min-h-[50vh] min-w-0 flex-col items-center justify-center text-center",
        )}
      >
        <h1 className={cn(PUBLIC_H1, "mb-2 text-primary-ink")}>404</h1>
        <h2 className={cn(PUBLIC_H3_FEATURE, "mb-3")}>{t("notFound.title")}</h2>
        <p className="mb-8 max-w-md text-[17px] leading-[1.65] text-[hsl(var(--landing-ink-secondary))]">
          {t("notFound.description")}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 max-[560px]:w-full">
          <Link
            to="/"
            className={cn(PUBLIC_CTA, "inline-flex items-center justify-center")}
          >
            {t("common.backToHome")}
          </Link>
          <Link to="/blog" className={SECONDARY_LINK}>
            {t("blog.title")}
          </Link>
          <Link to="/app/jobs" className={SECONDARY_LINK}>
            {t("notFound.goToApp")}
          </Link>
        </div>
      </div>
    </PublicPageShell>
  );
}
