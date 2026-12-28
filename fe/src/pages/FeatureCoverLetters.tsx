import type { ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle } from "lucide-react";
import { FromTheBlog } from "@/features/blog/components/FromTheBlog";
import { FeatureFaq } from "@/features/home/components/FeatureFaq";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_BODY,
  PUBLIC_CARD,
  PUBLIC_CONTAINER,
  PUBLIC_CTA,
  PUBLIC_H1,
  PUBLIC_H2,
  PUBLIC_HERO,
  PUBLIC_LEAD,
  PUBLIC_READING_MEASURE,
  PUBLIC_SECTION,
  PUBLIC_SMALL,
} from "@/features/home/lib/publicStyles";
import { authBackgroundState } from "@/features/auth/authBackground";
import { authPathFor } from "@/shared/lib/loginReturn";
import {
  PROMO_SIZES_FULL,
  promoScreenshot,
} from "@/shared/lib/promoScreenshots";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { cn } from "@/shared/lib/utils";
import { BrowserMockup } from "@/shared/ui/BrowserMockup";
import { Button } from "@/shared/ui/Button";
import { useAuthStore } from "@/stores/authStore";

const NS = "featurePages.coverLetters";
const PLATFORM_PATH = "/app/cover-letters";

const POINTS = ["point1", "point2", "point3"] as const;
const EXPORT_FORMATS = ["PDF", "DOCX"] as const;
const MOCK_CHIP = "rounded px-3 py-1.5 text-xs font-medium";

/** CTA labels are long in some languages, so they wrap (centred) instead of overflowing. */
const WRAPPING_CTA = cn(
  PUBLIC_CTA,
  "h-auto max-w-full whitespace-normal py-2 text-center",
);

interface CtaProps {
  readonly onCta: () => void;
}

function Hero({ onCta }: CtaProps) {
  const { t } = useTranslation();
  return (
    <section className={cn(PUBLIC_CONTAINER, PUBLIC_HERO)}>
      <p className={PUBLIC_SMALL}>{t(`${NS}.hero.badge`)}</p>
      <h1 className={cn(PUBLIC_H1, "mt-3 max-w-[860px]")}>
        {t(`${NS}.hero.title`)}
      </h1>
      <p className={cn(PUBLIC_LEAD, "mt-4 max-w-[680px]")}>
        {t(`${NS}.hero.subtitle`)}
      </p>
      <div className="mt-8">
        <Button className={WRAPPING_CTA} onClick={onCta}>
          {t(`${NS}.hero.cta`)}
        </Button>
      </div>
      <div className="mt-10">
        <p className={cn(PUBLIC_SMALL, "mb-3")}>{t("home.hero.demo")}</p>
        <BrowserMockup
          url="cursopus.com/app/cover-letters"
          {...promoScreenshot("07_cover_letters.png")}
          sizes={PROMO_SIZES_FULL}
          priority
          alt="Cursopus cover letters"
        />
      </div>
    </section>
  );
}

interface FeatureRowProps {
  readonly feature: "feature1" | "feature2";
  /** Without a visual the text runs alone at reading width. */
  readonly visual?: ReactNode;
}

function FeatureRow({ feature, visual }: FeatureRowProps) {
  const { t } = useTranslation();
  const text = (
    <div className={cn("min-w-0", !visual && PUBLIC_READING_MEASURE)}>
      <h2 className={PUBLIC_H2}>{t(`${NS}.${feature}.title`)}</h2>
      <p className={cn(PUBLIC_BODY, "mt-4")}>{t(`${NS}.${feature}.desc`)}</p>
      <ul className="mt-6 space-y-3">
        {POINTS.map((point) => (
          <li key={point} className="flex items-start gap-3">
            <CheckCircle
              aria-hidden="true"
              className="mt-1 h-5 w-5 shrink-0 text-primary-ink"
            />
            <span className={PUBLIC_BODY}>
              {t(`${NS}.${feature}.${point}`)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
  if (!visual) {
    return (
      <section className={PUBLIC_SECTION}>
        <div className={PUBLIC_CONTAINER}>{text}</div>
      </section>
    );
  }
  return (
    <section className={PUBLIC_SECTION}>
      <div
        className={cn(
          PUBLIC_CONTAINER,
          "grid items-center gap-12 lg:grid-cols-2 lg:gap-16",
        )}
      >
        {text}
        {visual}
      </div>
    </section>
  );
}

/** A drawn cover letter: header, a short example excerpt, edit and export chips. */
function MockLetter() {
  const { t } = useTranslation();
  return (
    <div className={cn(PUBLIC_CARD, "min-w-0 p-6")}>
      <div className="mb-4 flex min-w-0 items-center gap-2">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[hsl(var(--landing-lime-tint))] text-sm font-bold text-foreground">
          AI
        </div>
        <div className="min-w-0">
          <div className="text-sm font-semibold">
            {t(`${NS}.mockLetter.title`)}
          </div>
          <div className="text-xs text-muted-foreground">
            {t(`${NS}.mockLetter.company`)}
          </div>
        </div>
      </div>
      <div className="space-y-3 text-[15px] leading-[1.6] text-foreground">
        <p>{t(`${NS}.mockLetter.greeting`)}</p>
        <p>{t(`${NS}.mockLetter.excerpt`)}</p>
      </div>
      <div className="mt-4 flex gap-2">
        <div
          className={cn(
            MOCK_CHIP,
            "bg-[hsl(var(--landing-lime-tint))] text-foreground",
          )}
        >
          {t(`${NS}.mockLetter.editBtn`)}
        </div>
        {EXPORT_FORMATS.map((format) => (
          <div
            key={format}
            className={cn(MOCK_CHIP, "bg-muted text-muted-foreground")}
          >
            {format}
          </div>
        ))}
      </div>
    </div>
  );
}

function FinalCta({ onCta }: CtaProps) {
  const { t } = useTranslation();
  return (
    <section
      className={cn(
        PUBLIC_SECTION,
        "border-t border-[hsl(var(--landing-line-soft))]",
      )}
    >
      <div className={PUBLIC_CONTAINER}>
        <h2 className={cn(PUBLIC_H2, "max-w-[760px]")}>
          {t(`${NS}.cta.title`)}
        </h2>
        <p className={cn(PUBLIC_LEAD, "mt-4 max-w-[680px]")}>
          {t(`${NS}.cta.subtitle`)}
        </p>
        <div className="mt-8">
          <Button className={WRAPPING_CTA} onClick={onCta}>
            {t(`${NS}.cta.button`)}
          </Button>
        </div>
      </div>
    </section>
  );
}

export default function FeatureCoverLetters() {
  const navigate = useNavigate();
  const location = useLocation();
  const returnPath = location.pathname + location.search + location.hash;
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  usePageMeta({
    titleKey: `${NS}.meta.title`,
    descriptionKey: `${NS}.meta.description`,
  });

  const handleCta = () => {
    if (isAuthenticated) {
      navigate(PLATFORM_PATH);
    } else {
      // Over this page, like the navbar's Start free: closing returns here.
      navigate(authPathFor("/register", "", returnPath), {
        state: authBackgroundState(location),
      });
    }
  };

  return (
    <PublicPageShell returnPath={returnPath} platformPath={PLATFORM_PATH}>
      <Hero onCta={handleCta} />
      <FeatureRow feature="feature1" visual={<MockLetter />} />
      <FeatureRow feature="feature2" />
      <FeatureFaq ns={NS} path="/features/cover-letters" />
      <FromTheBlog clusters={["cover-letters"]} />
      <FinalCta onCta={handleCta} />
    </PublicPageShell>
  );
}
