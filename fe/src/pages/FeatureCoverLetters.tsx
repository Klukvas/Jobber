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
  PUBLIC_LABEL,
  PUBLIC_LEAD,
  PUBLIC_SECTION,
  PUBLIC_SECTION_BAND,
  PUBLIC_SMALL,
} from "@/features/home/lib/publicStyles";
import { authPathFor } from "@/shared/lib/loginReturn";
import {
  promoScreenshotDarkSrc,
  promoScreenshotSrc,
} from "@/shared/lib/promoScreenshots";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { cn } from "@/shared/lib/utils";
import { BrowserMockup } from "@/shared/ui/BrowserMockup";
import { Button } from "@/shared/ui/Button";
import { useAuthStore } from "@/stores/authStore";

const NS = "featurePages.coverLetters";
const PLATFORM_PATH = "/app/cover-letters";

const POINTS = ["point1", "point2", "point3"] as const;
const LETTER_LINES = [
  ["w-full", "w-5/6", "w-full", "w-4/5"],
  ["w-full", "w-full", "w-3/4"],
  ["w-full", "w-5/6", "w-2/3"],
] as const;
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
          width={2560}
          height={1600}
          url="cursopus.com/app/cover-letters"
          src={promoScreenshotSrc("07_cover_letters.png")}
          darkSrc={promoScreenshotDarkSrc("07_cover_letters.png")}
          alt="Cursopus cover letters"
        />
      </div>
    </section>
  );
}

function StatsBand() {
  const { t } = useTranslation();
  const stats = [
    { value: "AI", label: t(`${NS}.stats.generated`) },
    { value: t(`${NS}.stats.editorValue`), label: t(`${NS}.stats.timeToWrite`) },
    { value: "2", label: t(`${NS}.stats.formats`) },
  ];
  return (
    <section className={PUBLIC_SECTION_BAND}>
      <dl className={cn(PUBLIC_CONTAINER, "grid gap-8 sm:grid-cols-3")}>
        {stats.map(({ value, label }) => (
          <div key={label} className="flex min-w-0 flex-col-reverse">
            <dt className={cn(PUBLIC_BODY, "mt-1")}>{label}</dt>
            <dd className={cn(PUBLIC_H2, "break-words")}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

interface FeatureRowProps {
  readonly feature: "feature1" | "feature2";
  readonly visual: ReactNode;
  readonly isVisualFirst?: boolean;
}

function FeatureRow({ feature, visual, isVisualFirst = false }: FeatureRowProps) {
  const { t } = useTranslation();
  const text = (
    <div className="min-w-0">
      <p className={PUBLIC_LABEL}>{t(`${NS}.${feature}.label`)}</p>
      <h2 className={cn(PUBLIC_H2, "mt-3")}>{t(`${NS}.${feature}.title`)}</h2>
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
  return (
    <section className={PUBLIC_SECTION}>
      <div
        className={cn(
          PUBLIC_CONTAINER,
          "grid items-center gap-12 lg:grid-cols-2 lg:gap-16",
        )}
      >
        {isVisualFirst ? visual : text}
        {isVisualFirst ? text : visual}
      </div>
    </section>
  );
}

/** A drawn cover letter: header, placeholder paragraphs, edit and export chips. */
function MockLetter() {
  const { t } = useTranslation();
  return (
    <div className={cn(PUBLIC_CARD, "min-w-0 p-6")}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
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
        <div className="rounded-md bg-[hsl(var(--landing-lime-tint))] px-2 py-0.5 text-xs font-medium text-foreground">
          {t(`${NS}.mockLetter.badge`)}
        </div>
      </div>
      <div className="space-y-4">
        {LETTER_LINES.map((paragraph) => (
          <div key={paragraph.join(" ")} className="space-y-2">
            {paragraph.map((width, index) => (
              <div
                key={`${width}-${index}`}
                className={cn("h-2.5 rounded bg-accent", width)}
              />
            ))}
          </div>
        ))}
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
      navigate(authPathFor("/register", "", returnPath));
    }
  };

  return (
    <PublicPageShell returnPath={returnPath} platformPath={PLATFORM_PATH}>
      <Hero onCta={handleCta} />
      <StatsBand />
      <FeatureRow feature="feature1" visual={<MockLetter />} />
      <FeatureRow
        feature="feature2"
        isVisualFirst
        visual={
          <BrowserMockup
            className="min-w-0"
            width={2560}
            height={1600}
            url="cursopus.com/app/cover-letters"
            src={promoScreenshotSrc("07_cover_letters.png")}
            darkSrc={promoScreenshotDarkSrc("07_cover_letters.png")}
            alt="Cover letters library"
          />
        }
      />
      <FeatureFaq ns={NS} path="/features/cover-letters" />
      <FromTheBlog clusters={["cover-letters"]} />
      <FinalCta onCta={handleCta} />
    </PublicPageShell>
  );
}
