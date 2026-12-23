import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { FooterSection } from "@/features/home/components/FooterSection";
import { HomeNavbar } from "@/features/home/components/HomeNavbar";
import { PricingSection } from "@/features/home/components/PricingSection";
import { CHOOSE_PLAN_PATH } from "@/features/subscription/choosePlanLink";
import { authPathFor } from "@/shared/lib/loginReturn";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { PUBLIC_PLANS } from "@/features/home/lib/publicPlans";
import { useAuthStore } from "@/stores/authStore";

export default function Pricing() {
  const { t } = useTranslation();
  const location = useLocation();
  const closeReturn = location.pathname + location.search;
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const register = authPathFor("/register", location.search, closeReturn);
  const onRegister = () => navigate(register);
  const onGoPlatform = () => navigate("/app/jobs");
  const { free, pro } = PUBLIC_PLANS;
  const description = t("pricingPage.description", {
    freeJobs: free.jobs,
    proJobs: pro.jobs,
    freeCredits: free.credits,
    proCredits: pro.credits,
    price: pro.priceUsd,
  });
  usePageMeta({ titleKey: "pricingPage.title", description });

  return (
    <div
      data-testid="pricing-page"
      className="pricing-page dark landing-override min-h-screen bg-background text-foreground [&_footer_.text-slate-600]:text-slate-400"
    >
      <HomeNavbar
        isAuthenticated={isAuthenticated}
        onLogin={() => navigate(authPathFor("/login", location.search, closeReturn))}
        onRegister={onRegister}
        onGoPlatform={onGoPlatform}
        variant="pricing"
        darkHero
      />
      <main className="wrap-anywhere">
        <header className="mx-auto max-w-3xl px-6 pt-32 text-center">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            {t("pricingPage.title")}
          </h1>
          <p className="mt-4 leading-relaxed text-slate-400">{description}</p>
        </header>
        <PricingSection
          isAuthenticated={isAuthenticated}
          onRegister={onRegister}
          onGoPlatform={onGoPlatform}
          onChoosePlan={() => navigate(CHOOSE_PLAN_PATH)}
        />
      </main>
      <FooterSection />
    </div>
  );
}
