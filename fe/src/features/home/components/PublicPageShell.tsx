import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/shared/lib/utils";
import { authPathFor } from "@/shared/lib/loginReturn";
import {
  authOpenerState,
  readAuthOpener,
  withoutAuthOpener,
  type AuthOpener,
} from "@/features/auth/authOpener";
import { authBackgroundState } from "@/features/auth/authBackground";
import { scrollToSection } from "@/shared/lib/scrollToSection";
import { useAuthStore } from "@/stores/authStore";
import { FooterSection } from "./FooterSection";
import { LandingNavbar, type LandingAnchorId } from "./LandingNavbar";
import { MAIN_CONTENT_ID, SkipToContent } from "./SkipToContent";

interface PublicPageShellProps {
  readonly children: ReactNode;
  /** closeReturn passed to authPathFor: where closing the auth modal returns. */
  readonly returnPath: string;
  /** search passed to authPathFor (carries ?next=). */
  readonly authSearch?: string;
  /** Signed-in navbar CTA destination. */
  readonly platformPath?: string;
  readonly testId?: string;
  readonly mainClassName?: string;
  /** lang on <main> when the body language differs from the UI. */
  readonly contentLang?: string;
  /** Navbar anchors that exist on this page. */
  readonly inPageAnchors?: readonly LandingAnchorId[];
}

const HASH_SCROLL_DELAY_MS = 100;

function prefersReducedMotion(): boolean {
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/**
 * Scrolls to an in-page anchor the navbar linked to. Keyed on `location.key`
 * as well as the hash so a second click on the same anchor still scrolls.
 */
function useInPageAnchorScroll(anchors: readonly LandingAnchorId[]) {
  const { hash, key } = useLocation();
  const declared = anchors.join(" ");

  useEffect(() => {
    const id = hash.slice(1);
    if (!declared.split(" ").includes(id)) return;
    const timer = setTimeout(() => {
      scrollToSection(id, {
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    }, HASH_SCROLL_DELAY_MS);
    return () => clearTimeout(timer);
  }, [hash, key, declared]);
}

/**
 * The themed public-page frame: `.landing` scope, navbar, content, footer.
 * The chrome sits in `display: contents` wrappers carrying the UI language,
 * because pages with foreign-language bodies override `<html lang>`.
 */
export function PublicPageShell({
  children,
  returnPath,
  authSearch = "",
  platformPath = "/app/jobs",
  testId,
  mainClassName,
  contentLang,
  inPageAnchors = [],
}: PublicPageShellProps) {
  const { i18n } = useTranslation();
  const navigate = useNavigate();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const location = useLocation();
  // Read once. The page normally stays mounted under the auth modal it
  // opened; it is rebuilt only when the modal was shown over Home instead (a
  // reload while it was open), and then closing hands focus back this way.
  const [returnFocusTo] = useState(() => readAuthOpener(location.state));
  useInPageAnchorScroll(inPageAnchors);

  // The navbar (a child, so its effect has run) has used the opener; drop it
  // from the entry so a reload or a Back to this page does not focus again.
  // Same URL, so page tracking and scroll-to-top leave it alone.
  // Once only: under the page routes `navigate` changes with the pathname,
  // and a later run would send the visitor back to the arrival URL.
  const arrival = useRef<{
    location: typeof location;
    returnFocusTo: AuthOpener | null;
  } | null>({ location, returnFocusTo });
  useEffect(() => {
    if (!arrival.current) return;
    const { location: entry, returnFocusTo: opener } = arrival.current;
    arrival.current = null;
    if (!opener) return;
    navigate(
      { pathname: entry.pathname, search: entry.search, hash: entry.hash },
      { replace: true, state: withoutAuthOpener(entry.state) },
    );
  }, [navigate]);

  // The modal is drawn over this page, which stays where the reader left it.
  // The opener rides along for the reload case, where Home is drawn instead.
  const goToAuth = (opener: AuthOpener) =>
    navigate(authPathFor(`/${opener}`, authSearch, returnPath), {
      state: { ...authOpenerState(opener), ...authBackgroundState(location) },
    });

  return (
    <div className="landing flex min-h-screen flex-col" data-testid={testId}>
      <div className="contents" lang={i18n.language}>
        <SkipToContent />
        <LandingNavbar
          isAuthenticated={isAuthenticated}
          onLogin={() => goToAuth("login")}
          onRegister={() => goToAuth("register")}
          onGoPlatform={() => navigate(platformPath)}
          inPageAnchors={inPageAnchors}
          returnFocusTo={returnFocusTo}
        />
      </div>
      <main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={cn("flex-1 focus:outline-none", mainClassName)}
        lang={contentLang}
      >
        {children}
      </main>
      <div className="contents" lang={i18n.language}>
        <FooterSection />
      </div>
    </div>
  );
}
