import type { ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle } from "lucide-react";
import { FromTheBlog } from "@/features/blog/components/FromTheBlog";
import { FeatureFaq } from "@/features/home/components/FeatureFaq";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_BODY,
  PUBLIC_CONTAINER,
  PUBLIC_CTA,
  PUBLIC_H1,
  PUBLIC_H2,
  PUBLIC_HERO,
  PUBLIC_INLINE_LINK,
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

const NS = "featurePages.applications";
const PLATFORM_PATH = "/app/applications";

const POINTS = ["point1", "point2", "point3"] as const;
const STATS = [
  ["jobsValue", "users"],
  ["stagesValue", "responseRate"],
  ["analyticsValue", "timeSaved"],
] as const;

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
          url="cursopus.com/app/jobs"
          src={promoScreenshotSrc("01_applications_list.png")}
          darkSrc={promoScreenshotDarkSrc("01_applications_list.png")}
          alt="Cursopus applications list"
        />
      </div>
    </section>
  );
}

function StatsBand() {
  const { t } = useTranslation();
  return (
    <section className={PUBLIC_SECTION_BAND}>
      <dl className={cn(PUBLIC_CONTAINER, "grid gap-8 sm:grid-cols-3")}>
        {STATS.map(([value, label]) => (
          <div key={label} className="flex min-w-0 flex-col-reverse">
            <dt className={cn(PUBLIC_BODY, "mt-1")}>
              {t(`${NS}.stats.${label}`)}
            </dt>
            <dd className={cn(PUBLIC_H2, "break-words")}>
              {t(`${NS}.stats.${value}`)}
            </dd>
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

export default function FeatureApplications() {
  const { t } = useTranslation();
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
      <FeatureRow
        feature="feature1"
        isVisualFirst
        visual={
          <BrowserMockup
            className="min-w-0"
            width={2560}
            height={1600}
            url="cursopus.com/app/jobs"
            src={promoScreenshotSrc("01_applications_list.png")}
            darkSrc={promoScreenshotDarkSrc("01_applications_list.png")}
            alt="Applications list view"
          />
        }
      />
      <FeatureRow
        feature="feature2"
        visual={
          <BrowserMockup
            className="min-w-0"
            width={2560}
            height={1600}
            url="cursopus.com/app/analytics"
            src={promoScreenshotSrc("09_analytics_top.png")}
            darkSrc={promoScreenshotDarkSrc("09_analytics_top.png")}
            alt="Analytics dashboard"
          />
        }
      />
      <FeatureFaq ns={NS} path="/features/applications" />
      <p className={cn(PUBLIC_CONTAINER, "pt-12")}>
        <Link
          className={cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center")}
          to="/features/resume-tailoring"
        >
          {t(`${NS}.related`)}
        </Link>
      </p>
      <FromTheBlog clusters={["tracking"]} />
      <FinalCta onCta={handleCta} />
    </PublicPageShell>
  );
}
