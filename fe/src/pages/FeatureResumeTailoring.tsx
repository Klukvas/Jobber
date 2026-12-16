import { FromTheBlog } from "@/features/blog/components/FromTheBlog";
import { authPathFor } from "@/shared/lib/loginReturn";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ArrowRight, CheckCircle } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { HomeNavbar } from "@/features/home/components/HomeNavbar";
import { FooterSection } from "@/features/home/components/FooterSection";
import { TailoringReviewMock } from "@/features/home/components/TailoringReviewMock";
import { useAuthStore } from "@/stores/authStore";
import { FeatureFaq } from "@/features/home/components/FeatureFaq";
import { usePageMeta } from "@/shared/lib/usePageMeta";

const NS = "featurePages.resumeTailoring";

export default function FeatureResumeTailoring() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname + location.search + location.hash;
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  usePageMeta({
    titleKey: `${NS}.meta.title`,
    descriptionKey: `${NS}.meta.description`,
  });

  const handleCta = () => {
    if (isAuthenticated) {
      navigate("/app/jobs");
    } else {
      navigate(authPathFor("/register", "", path));
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <HomeNavbar
        darkHero
        isAuthenticated={isAuthenticated}
        onLogin={() => navigate(authPathFor("/login", "", path))}
        onRegister={() => navigate(authPathFor("/register", "", path))}
        onGoPlatform={() => navigate("/app/jobs")}
      />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 via-60% to-background pb-16 pt-32">
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute -top-24 right-1/3 h-96 w-96 rounded-full bg-lime-500/10 blur-3xl" />
            <div className="absolute left-1/4 top-32 h-64 w-64 rounded-full bg-lime-600/10 blur-3xl" />
          </div>

          <div className="relative mx-auto max-w-6xl px-4">
            <div className="mx-auto mb-14 max-w-3xl text-center text-white">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-400">
                <span className="h-1.5 w-1.5 rounded-full bg-lime-400" />
                {t(`${NS}.hero.badge`)}
              </div>
              <h1 className="mb-5 text-4xl font-bold tracking-tight sm:text-5xl lg:text-6xl">
                {t(`${NS}.hero.title`)}
              </h1>
              <p className="mb-8 text-lg leading-relaxed text-slate-400">
                {t(`${NS}.hero.subtitle`)}
              </p>
              <Button
                size="lg"
                className="h-auto min-h-11 max-w-full whitespace-normal px-5 py-2 sm:px-8"
                onClick={handleCta}
              >
                {t(`${NS}.hero.cta`)}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </div>

            <figure className="dark landing-override mx-auto max-w-[560px]">
              <figcaption className="mb-3 text-center text-xs text-slate-400">
                {t("home.hero.demo")}
              </figcaption>
              <TailoringReviewMock />
            </figure>
          </div>
        </section>
        <section className="border-y bg-muted/30 py-12 text-center">
          <div className="mx-auto max-w-4xl px-4">
            <h2 className="mb-8 text-2xl font-bold">
              {t(`${NS}.parts.title`)}
            </h2>
            <dl className="grid divide-y sm:grid-cols-3 sm:divide-x sm:divide-y-0">
              {[
                ["current", "jobs.tailoring.before"],
                ["suggested", "jobs.tailoring.after"],
                ["source", `${NS}.parts.sourceLabel`],
              ].map(([part, label]) => (
                <div key={part} className="px-4 py-4 sm:py-0">
                  <dt className="font-semibold text-primary-ink">{t(label)}</dt>
                  <dd className="mt-1 text-sm text-muted-foreground">
                    {t(`${NS}.parts.${part}`)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <div className="mx-auto grid max-w-6xl gap-14 px-6 py-20 lg:grid-cols-2 lg:gap-20">
          {["feature1", "feature2"].map((feature) => (
            <section key={feature}>
              <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-primary-ink">
                {t(`${NS}.${feature}.label`)}
              </p>
              <h2 className="mb-4 text-3xl font-bold leading-tight">
                {t(`${NS}.${feature}.title`)}
              </h2>
              <p className="mb-8 leading-relaxed text-muted-foreground">
                {t(`${NS}.${feature}.desc`)}
              </p>
              <ul className="space-y-3">
                {["point1", "point2", "point3"].map((point) => (
                  <li key={point} className="flex items-start gap-3">
                    <CheckCircle
                      aria-hidden="true"
                      className="mt-0.5 h-5 w-5 shrink-0 text-primary-ink"
                    />
                    <span className="text-sm text-muted-foreground">
                      {t(`${NS}.${feature}.${point}`)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <div className="text-center">
          <Link
            className="inline-flex min-h-11 items-center text-primary-ink underline"
            to="/guides/tailor-resume-with-claude"
          >
            {t("home.footer.guideClaude")}
          </Link>
        </div>
        <FeatureFaq ns={NS} path="/features/resume-tailoring" />
        <FromTheBlog clusters={["resumes"]} />

        {/* CTA */}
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
            <p className="mt-4">
              <Link
                to="/pricing"
                className="inline-flex min-h-11 items-center gap-1 font-medium text-primary-ink hover:underline"
              >
                {t("home.footer.pricing")} <span aria-hidden="true">→</span>
              </Link>
            </p>
          </div>
        </section>
      </main>

      <FooterSection />
    </div>
  );
}
