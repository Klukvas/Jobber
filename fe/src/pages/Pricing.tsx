import { Link, useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FooterSection } from "@/features/home/components/FooterSection";
import { HomeNavbar } from "@/features/home/components/HomeNavbar";
import { PricingSection } from "@/features/home/components/PricingSection";
import { CHOOSE_PLAN_PATH } from "@/features/subscription/choosePlanLink";
import { authPathFor } from "@/shared/lib/loginReturn";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { buttonVariants } from "@/shared/ui/buttonVariants";
import { useAuthStore } from "@/stores/authStore";

// Free and Pro limits from be/config/plans.yaml.
const LIMITS = [
  ["jobs", 25, 100],
  ["resumes", 1, 10],
  ["builders", 2, 10],
  ["letters", 1, 10],
  ["credits", 30, 500],
] as const;

export default function Pricing() {
  const { t } = useTranslation();
  const location = useLocation();
  const closeReturn = location.pathname + location.search;
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const register = authPathFor("/register", location.search, closeReturn);
  const onRegister = () => navigate(register);
  const onGoPlatform = () => navigate("/app/jobs");
  usePageMeta({ titleKey: "pricingPage.title", descriptionKey: "pricingPage.description" });

  return (
    <div className="dark landing-override min-h-screen bg-background text-foreground">
      <HomeNavbar
        isAuthenticated={isAuthenticated}
        onLogin={() => navigate(authPathFor("/login", location.search, closeReturn))}
        onRegister={onRegister}
        onGoPlatform={onGoPlatform}
        darkHero
      />
      <main>
        <header className="mx-auto max-w-3xl px-6 pt-32 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{t("pricingPage.title")}</h1>
          <p className="mt-4 leading-relaxed text-slate-400">{t("pricingPage.description")}</p>
        </header>
        <PricingSection
          isAuthenticated={isAuthenticated}
          onRegister={onRegister}
          onGoPlatform={onGoPlatform}
          onChoosePlan={() => navigate(CHOOSE_PLAN_PATH)}
        />
        <section className="mx-auto max-w-3xl px-6 pb-20">
          <table className="w-full text-left text-sm [&_td]:px-2 [&_th]:px-2 [&_tr]:h-12 [&_tr]:border-b">
            <caption className="mb-6 text-left text-2xl font-bold">{t("pricingPage.comparison")}</caption>
            <thead>
              <tr>
                <th scope="col">{t("pricingPage.feature")}</th>
                <th scope="col">{t("home.pricing.free")}</th>
                <th scope="col">{t("home.pricing.pro")}</th>
              </tr>
            </thead>
            <tbody>
              {LIMITS.map(([key, free, pro]) => (
                <tr key={key}>
                  <th scope="row">{t(`pricingPage.${key}`)}</th>
                  <td>{free}</td>
                  <td>{pro}</td>
                </tr>
              ))}
              <tr>
                <th scope="row"><Link className="underline" to="/docs/mcp">{t("pricingPage.mcp")}</Link></th>
                <td>{t("pricingPage.unavailable")}</td>
                <td>{t("pricingPage.included")}</td>
              </tr>
            </tbody>
          </table>
          <Link className={buttonVariants({ className: "mt-8" })} to={isAuthenticated ? "/app/jobs" : register}>
            {t(isAuthenticated ? "pricingPage.goToApp" : "home.pricing.freeCta")}
          </Link>
        </section>
      </main>
      <FooterSection />
    </div>
  );
}
