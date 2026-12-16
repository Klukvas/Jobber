import { FromTheBlog } from "@/features/blog/components/FromTheBlog";
import { authPathFor } from "@/shared/lib/loginReturn";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, CheckCircle } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { HomeNavbar } from "@/features/home/components/HomeNavbar";
import { FooterSection } from "@/features/home/components/FooterSection";
import { BrowserMockup } from "@/shared/ui/BrowserMockup";
import { FeatureFaq } from "@/features/home/components/FeatureFaq";
import { useAuthStore } from "@/stores/authStore";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { promoScreenshotSrc } from "@/shared/lib/promoScreenshots";

const NS = "featurePages.applications";

const FEATURE1_POINTS = ["point1", "point2", "point3"] as const;
const FEATURE2_POINTS = ["point1", "point2", "point3"] as const;

export default function FeatureApplications() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  usePageMeta({
    titleKey: `${NS}.meta.title`,
    descriptionKey: `${NS}.meta.description`,
  });

  const handleCta = () => {
    if (isAuthenticated) {
      navigate("/app/applications");
    } else {
      navigate(
        authPathFor(
          "/register",
          "",
          location.pathname + location.search + location.hash,
        ),
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <HomeNavbar
        darkHero
        isAuthenticated={isAuthenticated}
        onLogin={() =>
          navigate(
            authPathFor(
              "/login",
              "",
              location.pathname + location.search + location.hash,
            ),
          )
        }
        onRegister={() =>
          navigate(
            authPathFor(
              "/register",
              "",
              location.pathname + location.search + location.hash,
            ),
          )
        }
        onGoPlatform={() => navigate("/app/applications")}
      />

      <main className="flex-1">
        {/* Hero — dark gradient, centered text + screenshot below */}
        <section className="relative overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-background pb-0 pt-32">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -top-32 left-1/3 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />
            <div className="absolute right-1/4 top-16 h-72 w-72 rounded-full bg-lime-500/10 blur-3xl" />
          </div>

          <div className="relative mx-auto max-w-6xl px-4">
            <div className="mx-auto mb-14 max-w-3xl text-center text-white">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {t(`${NS}.hero.badge`)}
              </div>
              <h1 className="mb-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
                {t(`${NS}.hero.title`)}
              </h1>
              <p className="mb-8 text-lg leading-relaxed text-slate-400">
                {t(`${NS}.hero.subtitle`)}
              </p>
              <Button size="lg" onClick={handleCta}>
                {t(`${NS}.hero.cta`)}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>

            {/* Screenshot — overflows into the next section */}
            <div className="relative mx-auto max-w-5xl">
              <p className="mb-3 text-center text-xs text-slate-400">
                {t("home.hero.demo")}
              </p>
              <div className="absolute inset-x-0 -bottom-8 h-40 bg-gradient-to-t from-background to-transparent" />
              <BrowserMockup
                width={2560}
                height={1600}
                dark
                url="cursopus.com/app/jobs"
                src={promoScreenshotSrc("01_applications_list.png")}
                alt="Cursopus applications list"
              />
            </div>
          </div>
        </section>

        {/* Stats bar */}
        <section className="border-y bg-muted/30 py-12">
          <div className="mx-auto max-w-3xl px-4">
            <div className="grid grid-cols-1 divide-y text-center sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              <div className="min-w-0 px-3 py-4 sm:px-6 sm:py-0">
                <div className="break-words text-2xl font-bold text-primary-ink sm:text-3xl">
                  {t(`${NS}.stats.jobsValue`)}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {t(`${NS}.stats.users`)}
                </div>
              </div>
              <div className="min-w-0 px-3 py-4 sm:px-6 sm:py-0">
                <div className="break-words text-2xl font-bold text-primary-ink sm:text-3xl">
                  {t(`${NS}.stats.stagesValue`)}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {t(`${NS}.stats.responseRate`)}
                </div>
              </div>
              <div className="min-w-0 px-3 py-4 sm:px-6 sm:py-0">
                <div className="break-words text-2xl font-bold text-primary-ink sm:text-3xl">
                  {t(`${NS}.stats.analyticsValue`)}
                </div>
                <div className="mt-1 text-sm text-muted-foreground">
                  {t(`${NS}.stats.timeSaved`)}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Feature 1 — screenshot left, text right */}
        <section className="py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div className="grid items-center gap-16 lg:grid-cols-2">
              <BrowserMockup
                width={2560}
                height={1600}
                url="cursopus.com/app/jobs"
                src={promoScreenshotSrc("01_applications_list.png")}
                alt="Applications list view"
              />
              <div>
                <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary-ink">
                  {t(`${NS}.feature1.label`)}
                </p>
                <h2 className="mb-4 text-3xl font-bold leading-tight">
                  {t(`${NS}.feature1.title`)}
                </h2>
                <p className="mb-8 leading-relaxed text-muted-foreground">
                  {t(`${NS}.feature1.desc`)}
                </p>
                <ul className="space-y-3">
                  {FEATURE1_POINTS.map((p) => (
                    <li key={p} className="flex items-start gap-3">
                      <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary-ink" />
                      <span className="text-sm text-muted-foreground">
                        {t(`${NS}.feature1.${p}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* Feature 2 — text left, screenshot right */}
        <section className="bg-muted/30 py-24">
          <div className="mx-auto max-w-6xl px-4">
            <div className="grid items-center gap-16 lg:grid-cols-2">
              <div>
                <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary-ink">
                  {t(`${NS}.feature2.label`)}
                </p>
                <h2 className="mb-4 text-3xl font-bold leading-tight">
                  {t(`${NS}.feature2.title`)}
                </h2>
                <p className="mb-8 leading-relaxed text-muted-foreground">
                  {t(`${NS}.feature2.desc`)}
                </p>
                <ul className="space-y-3">
                  {FEATURE2_POINTS.map((p) => (
                    <li key={p} className="flex items-start gap-3">
                      <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary-ink" />
                      <span className="text-sm text-muted-foreground">
                        {t(`${NS}.feature2.${p}`)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <BrowserMockup
                width={2560}
                height={1600}
                url="cursopus.com/app/analytics"
                src={promoScreenshotSrc("09_analytics_top.png")}
                alt="Analytics dashboard"
              />
            </div>
          </div>
        </section>

        <FeatureFaq ns={NS} path="/features/applications" />

        <p className="px-4 pt-12 text-center">
          <Link
            className="font-medium text-primary-ink hover:underline"
            to="/features/resume-tailoring"
          >
            {t(`${NS}.related`)}
          </Link>
        </p>

        <FromTheBlog clusters={["tracking"]} />

        {/* CTA banner */}
        <section className="py-24 text-center">
          <div className="mx-auto max-w-2xl px-4">
            <h2 className="mb-4 text-4xl font-bold">{t(`${NS}.cta.title`)}</h2>
            <p className="mb-8 text-lg text-muted-foreground">
              {t(`${NS}.cta.subtitle`)}
            </p>
            <Button size="lg" onClick={handleCta}>
              {t(`${NS}.cta.button`)}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </div>
        </section>
      </main>

      <FooterSection />
    </div>
  );
}
