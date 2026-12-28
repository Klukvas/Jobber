import { AICreditConfirmation } from "@/features/subscription/components/AICreditConfirmation";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router-dom";
import { router } from "./router";
import { I18nextProvider } from "react-i18next";
import i18n from "@/shared/lib/i18n";
import { useEffect, useSyncExternalStore } from "react";
import { useThemeStore } from "@/stores/themeStore";
import { AuthProvider } from "./providers/AuthProvider";
import { GlobalErrorBoundary } from "@/shared/ui/GlobalErrorBoundary";
import { ConsentHost } from "@/shared/ui/CookieConsent";
import { isHomeSurface } from "./landingBodyClass";
import { getAuthModalRoute } from "@/features/auth/authModalRoutes";
import { readAuthBackground } from "@/features/auth/authBackground";
import { Toaster } from "sonner";
import { getQueryClient } from "@/shared/lib/queryClient";

/**
 * The pathname of the page on screen. An auth modal a public page opened is
 * drawn over that page, not over Home.
 */
function shownPathname(): string {
  const { pathname, state } = router.state.location;
  if (!getAuthModalRoute(pathname)) return pathname;
  return readAuthBackground(state)?.pathname ?? pathname;
}

// Written by the Home page (JsonLd, FaqJsonLd) and baked into its prerender.
const HOME_JSON_LD_IDS = ["jobber-jsonld", "jobber-faq-jsonld"] as const;

export function Providers() {
  // Subscribe outside RouterProvider so print navigation also unmounts overlays
  // and releases consent's body padding before the renderer measures the page.
  const pathname = useSyncExternalStore(
    router.subscribe,
    () => router.state.location.pathname,
  );
  const originKey = useSyncExternalStore(
    router.subscribe,
    () => router.state.location.key,
  );
  const isResumePrint = pathname.replace(/\/$/, "") === "/print/resume";
  const shownPage = useSyncExternalStore(router.subscribe, shownPathname);
  const homeSurface = isHomeSurface(shownPage);
  const theme = useThemeStore((state) => state.theme);

  // The prerendered Home page is also the SPA fallback, so its structured data
  // is in the document on every direct load. It describes Home only: drop it
  // from any other route. Owned here rather than in RootLayout because the
  // print route is a sibling of it and can be the first thing loaded.
  useEffect(() => {
    if (homeSurface) return;
    for (const id of HOME_JSON_LD_IDS) {
      document
        .querySelectorAll(`script#${id}`)
        .forEach((script) => script.remove());
    }
  }, [homeSurface, pathname]);

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove("light", "dark");
    root.classList.add(theme);
  }, [theme]);

  return (
    <GlobalErrorBoundary>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={getQueryClient()}>
          <AuthProvider>
            <ConsentHost homeSurface={homeSurface} print={isResumePrint}>
              <RouterProvider router={router} />
              {!isResumePrint && (
                <>
                  <Toaster position="top-right" richColors closeButton />
                  <AICreditConfirmation originKey={originKey} />
                </>
              )}
            </ConsentHost>
          </AuthProvider>
        </QueryClientProvider>
      </I18nextProvider>
    </GlobalErrorBoundary>
  );
}
