import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircle } from "lucide-react";
import { FromTheBlog } from "@/features/blog/components/FromTheBlog";
import { FeatureFaq } from "@/features/home/components/FeatureFaq";
import { HeroPicture } from "@/features/home/components/HeroPicture";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_BODY,
  PUBLIC_CONTAINER,
  PUBLIC_CTA,
  PUBLIC_H1,
  PUBLIC_H2,
  PUBLIC_HERO,
  PUBLIC_INLINE_LINK,
  PUBLIC_LEAD,
  PUBLIC_SECTION,
  PUBLIC_SECTION_BAND,
  PUBLIC_SMALL,
} from "@/features/home/lib/publicStyles";
import { authBackgroundState } from "@/features/auth/authBackground";
import { authPathFor } from "@/shared/lib/loginReturn";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/Button";
import { useAuthStore } from "@/stores/authStore";

const NS = "featurePages.resumeTailoring";
const PLATFORM_PATH = "/app/jobs";

const FEATURES = ["feature1", "feature2"] as const;
const POINTS = ["point1", "point2", "point3"] as const;
const PARTS = [
  ["current", "jobs.tailoring.before"],
  ["suggested", "jobs.tailoring.after"],
  ["source", `${NS}.parts.sourceLabel`],
] as const;

/** CTA labels are long in some languages, so they wrap (centred) instead of overflowing. */
const WRAPPING_CTA = cn(
  PUBLIC_CTA,
  "h-auto max-w-full whitespace-normal py-2 text-center",
);
const TARGET_LINK = cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center");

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
      <div className="mt-10 max-w-[640px]">
        <p className={cn(PUBLIC_SMALL, "mb-3")}>{t("home.hero.demo")}</p>
        <HeroPicture />
      </div>
    </section>
  );
}

function PartsBand() {
  const { t } = useTranslation();
  return (
    <section className={PUBLIC_SECTION_BAND}>
      <div className={PUBLIC_CONTAINER}>
        <h2 className={PUBLIC_H2}>{t(`${NS}.parts.title`)}</h2>
        <dl className="mt-8 grid gap-8 sm:grid-cols-3">
          {PARTS.map(([part, label]) => (
            <div key={part} className="min-w-0">
              <dt className="text-lg font-semibold">{t(label)}</dt>
              <dd className={cn(PUBLIC_BODY, "mt-2")}>
                {t(`${NS}.parts.${part}`)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function FeatureColumns() {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        PUBLIC_CONTAINER,
        PUBLIC_SECTION,
        "grid gap-14 lg:grid-cols-2 lg:gap-20",
      )}
    >
      {FEATURES.map((feature) => (
        <section key={feature} className="min-w-0">
          <h2 className={PUBLIC_H2}>{t(`${NS}.${feature}.title`)}</h2>
          <p className={cn(PUBLIC_BODY, "mt-4")}>
            {t(`${NS}.${feature}.desc`)}
          </p>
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
        </section>
      ))}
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
        <p className="mt-4">
          <Link to="/pricing" className={cn(TARGET_LINK, "gap-1")}>
            {t("home.footer.pricing")} <span aria-hidden="true">→</span>
          </Link>
        </p>
      </div>
    </section>
  );
}

export default function FeatureResumeTailoring() {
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
      // Over this page, like the navbar's Start free: closing returns here.
      navigate(authPathFor("/register", "", returnPath), {
        state: authBackgroundState(location),
      });
    }
  };

  return (
    <PublicPageShell returnPath={returnPath} platformPath={PLATFORM_PATH}>
      <Hero onCta={handleCta} />
      <PartsBand />
      <FeatureColumns />
      <p className={PUBLIC_CONTAINER}>
        <Link className={TARGET_LINK} to="/guides/tailor-resume-with-claude">
          {t("home.footer.guideClaude")}
        </Link>
      </p>
      <FeatureFaq ns={NS} path="/features/resume-tailoring" />
      <FromTheBlog clusters={["resumes"]} />
      <FinalCta onCta={handleCta} />
    </PublicPageShell>
  );
}
