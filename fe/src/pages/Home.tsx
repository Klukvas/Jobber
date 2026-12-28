import { authPathFor, readAuthCloseReturn } from "@/shared/lib/loginReturn";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import { getAuthModalRoute } from "@/features/auth/authModalRoutes";
import { authOpenerState, readAuthOpener } from "@/features/auth/authOpener";
import { CHOOSE_PLAN_PATH } from "@/features/subscription/choosePlanLink";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { scrollToSection } from "@/shared/lib/scrollToSection";
import { LoginModal } from "@/features/auth/modals/LoginModal";
import { RegisterModal } from "@/features/auth/modals/RegisterModal";
import { ForgotPasswordModal } from "@/features/auth/modals/ForgotPasswordModal";
import { LandingNavbar } from "@/features/home/components/LandingNavbar";
import { JsonLd } from "@/features/home/components/JsonLd";
import { HeroSection } from "@/features/home/components/HeroSection";
import { FeatureSlider } from "@/features/home/components/FeatureSlider";
import { AiLimitsSection } from "@/features/home/components/AiLimitsSection";
import { PUBLIC_PLANS } from "@/features/home/lib/publicPlans";
import { HomeConsentSlot } from "@/shared/ui/CookieConsent";
import { PricingSection } from "@/features/home/components/PricingSection";
import { FaqSection } from "@/features/home/components/FaqSection";
import { FooterCtaSection } from "@/features/home/components/FooterCtaSection";
import { FooterSection } from "@/features/home/components/FooterSection";

const FREE_PLAN = PUBLIC_PLANS.free;
const PRO_PLAN = PUBLIC_PLANS.pro;

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

export default function Home() {
  const location = useLocation();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  usePageMeta({
    titleKey: "seo.home.title",
    descriptionKey: "seo.home.description",
  });

  // The `landing-page` body class this page needs is not added here. It is
  // owned by RootLayout, keyed on the route — see `app/landingBodyClass.ts`.
  // Mounting is the wrong signal for it: the prerendered home page is also the
  // SPA fallback, so every direct load of `/app/*` arrived with the class
  // already set and no landing page to remove it.

  // Keyed on `location.key`, not on the hash alone. The footer's "FAQ" link
  // points at `/#faq` from the landing page itself, so the second click
  // navigates to the hash the URL already carries: with only the hash in the
  // deps the effect never re-ran, and the link did nothing at all for anyone
  // who had scrolled away since the first one. Every navigation gets a fresh
  // key, so the same anchor works however many times it is used.
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const timer = setTimeout(() => {
      const behavior = prefersReducedMotion() ? "auto" : "smooth";
      if (id === "top") window.scrollTo({ top: 0, behavior });
      else scrollToSection(id, { behavior });
    }, 100);
    return () => clearTimeout(timer);
  }, [location.hash, location.key]);

  const activeModal = getAuthModalRoute(location.pathname);

  const openLogin = () => navigate(authPathFor("/login", location.search));
  const openRegister = () =>
    navigate(authPathFor("/register", location.search));
  // A public page that opened the modal is rebuilt on close and hands focus
  // back to its opener. Kept from arrival: switching modals drops the state.
  // Read from the store, not this render: a successful sign-in closes the
  // modal right after setAuth and goes on to the app, and Back from there
  // must not land on an entry that still asks for focus.
  const [authOpener] = useState(() => readAuthOpener(location.state));
  const closeModal = () => {
    const returnsFocus =
      authOpener && !useAuthStore.getState().isAuthenticated;
    navigate(readAuthCloseReturn(location.search), {
      state: returnsFocus ? authOpenerState(authOpener) : undefined,
    });
  };
  const switchToRegister = () =>
    navigate(authPathFor("/register", location.search));
  const switchToLogin = () => navigate(authPathFor("/login", location.search));
  const openForgotPassword = () =>
    navigate(authPathFor("/forgot-password", location.search));
  const goPlatform = () => navigate("/app/jobs");
  const choosePlan = () => navigate(CHOOSE_PLAN_PATH);

  const actionProps = {
    isAuthenticated,
    onRegister: openRegister,
    onGoPlatform: goPlatform,
  };

  return (
    <>
      {/* The public palette is scoped to this wrapper and follows the theme
          <html> carries. The auth modals below stay outside it and use the
          app tokens, which follow the same class. */}
      <div
        data-testid="landing-home"
        className="landing landing-home flex min-h-screen flex-col"
      >
        <JsonLd />
        <LandingNavbar
          isAuthenticated={isAuthenticated}
          onLogin={openLogin}
          onRegister={openRegister}
          onGoPlatform={goPlatform}
        />
        <main id="top" className="flex-1">
          <HeroSection
            {...actionProps}
            freeCredits={FREE_PLAN.credits}
            freeRuns={FREE_PLAN.approxTailoringRuns}
            priceUsd={PRO_PLAN.priceUsd}
          />
          <HomeConsentSlot />
          <FeatureSlider
            {...actionProps}
            freeCredits={FREE_PLAN.credits}
            priceUsd={PRO_PLAN.priceUsd}
          />
          <AiLimitsSection />
          <PricingSection {...actionProps} onChoosePlan={choosePlan} />
          <FaqSection />
          <FooterCtaSection {...actionProps} priceUsd={PRO_PLAN.priceUsd} />
        </main>
        <FooterSection />
      </div>

      {/* Modals rendered outside the landing wrapper to use the user's theme */}
      <LoginModal
        open={activeModal === "login"}
        onOpenChange={(open) => !open && closeModal()}
        onSwitchToRegister={switchToRegister}
        onForgotPassword={openForgotPassword}
      />
      <RegisterModal
        open={activeModal === "register"}
        onOpenChange={(open) => !open && closeModal()}
        onSwitchToLogin={switchToLogin}
      />
      <ForgotPasswordModal
        open={activeModal === "forgot-password"}
        onOpenChange={(open) => !open && closeModal()}
        onBackToLogin={switchToLogin}
      />
    </>
  );
}
