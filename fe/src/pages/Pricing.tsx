import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PricingSection } from "@/features/home/components/PricingSection";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_CONTAINER,
  PUBLIC_H1,
  PUBLIC_HERO,
  PUBLIC_LEAD,
} from "@/features/home/lib/publicStyles";
import { CHOOSE_PLAN_PATH } from "@/features/subscription/choosePlanLink";
import { authBackgroundState } from "@/features/auth/authBackground";
import { authPathFor } from "@/shared/lib/loginReturn";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { cn } from "@/shared/lib/utils";
import { PUBLIC_PLANS } from "@/features/home/lib/publicPlans";
import { useAuthStore } from "@/stores/authStore";

export default function Pricing() {
  const { t } = useTranslation();
  const location = useLocation();
  const closeReturn = location.pathname + location.search;
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const register = authPathFor("/register", location.search, closeReturn);
  // Over this page, like the navbar's Start free: closing returns to the table.
  const onRegister = () =>
    navigate(register, { state: authBackgroundState(location) });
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
    <PublicPageShell
      returnPath={closeReturn}
      authSearch={location.search}
      testId="pricing-page"
      mainClassName="wrap-anywhere"
      inPageAnchors={["pricing"]}
    >
      <header className={cn(PUBLIC_CONTAINER, PUBLIC_HERO, "pb-0 md:pb-0")}>
        <h1 className={PUBLIC_H1}>{t("pricingPage.title")}</h1>
        <p className={cn(PUBLIC_LEAD, "mt-4 max-w-[680px]")}>{description}</p>
      </header>
      <PricingSection
        isAuthenticated={isAuthenticated}
        onRegister={onRegister}
        onGoPlatform={onGoPlatform}
        onChoosePlan={() => navigate(CHOOSE_PLAN_PATH)}
      />
    </PublicPageShell>
  );
}
