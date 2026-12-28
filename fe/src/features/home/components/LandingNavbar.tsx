import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { LogoMark } from "@/shared/ui/Logo";
import { LanguageSwitcher } from "@/shared/ui/LanguageSwitcher";
import { cn } from "@/shared/lib/utils";
import { isRendered } from "@/shared/lib/visibility";
import type { AuthOpener } from "@/features/auth/authOpener";
import {
  LANDING_CHIP_ACTIVE,
  LANDING_CHIP_IDLE,
  LANDING_CTA_CLASS,
  LANDING_FOCUS,
} from "../lib/publicStyles";
import { ThemeChoiceGroup, ThemeIconToggle } from "./LandingThemeToggle";
import { useTopInset } from "./useTopInset";

export type LandingAnchorId = "how-it-works" | "pricing" | "faq";

interface LandingNavbarProps {
  readonly isAuthenticated: boolean;
  readonly onLogin: () => void;
  readonly onRegister: () => void;
  readonly onGoPlatform: () => void;
  /** Anchor ids that exist on the current page. Others link to "/#id". */
  readonly inPageAnchors?: readonly LandingAnchorId[];
  /** The control to focus on mount: an auth modal it opened just closed. */
  readonly returnFocusTo?: AuthOpener | null;
}

/** The mobile menu the hamburger opens, named so it can point `aria-controls` at it. */
const MOBILE_MENU_ID = "home-mobile-menu";

const LANDING_LINK =
  `inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-base text-[hsl(var(--landing-ink-secondary))] ` +
  `transition-colors motion-reduce:transition-none hover:text-foreground ${LANDING_FOCUS}`;

const LANDING_HEADER_CTA = `${LANDING_CTA_CLASS} min-h-11 px-4 text-[15px] max-[560px]:w-auto`;

const LANDING_ANCHORS = [
  { id: "how-it-works", labelKey: "home.nav.features" },
  { id: "pricing", labelKey: "home.nav.pricing" },
  { id: "faq", labelKey: "home.nav.faq" },
] as const satisfies readonly { id: LandingAnchorId; labelKey: string }[];

// Inline in the mobile menu: a dropdown would be clipped by the scrolling panel.
const MOBILE_LANGUAGES = [
  { code: "en", label: "EN" },
  { code: "ru", label: "RU" },
  { code: "uk", label: "UK" },
] as const;

export function LandingNavbar({
  isAuthenticated,
  onLogin,
  onRegister,
  onGoPlatform,
  inPageAnchors = [],
  returnFocusTo = null,
}: LandingNavbarProps) {
  const { t, i18n } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const loginRef = useRef<HTMLButtonElement>(null);
  const headerCtaRef = useRef<HTMLButtonElement>(null);
  useTopInset(barRef);

  // Mount only: the page was rebuilt under a closing auth modal. Below md the
  // desktop controls are hidden and the modal was opened from the menu, whose
  // toggle is what the landing page's own dialog returns to as well.
  const initialReturnFocus = useRef(returnFocusTo);
  useEffect(() => {
    const opener = initialReturnFocus.current;
    if (!opener) return;
    const desktopTrigger =
      opener === "login" ? loginRef.current : headerCtaRef.current;
    const target =
      desktopTrigger && isRendered(desktopTrigger)
        ? desktopTrigger
        : menuToggleRef.current;
    target?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      menuToggleRef.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  // The dialog these open restores focus to whatever opened it. The menu row
  // that was clicked is about to unmount (and Safari does not focus a button
  // on click), so the persistent trigger takes focus first and is what the
  // dialog remembers.
  const openFromMenu = (action: () => void) => {
    menuToggleRef.current?.focus({ preventScroll: true });
    setMenuOpen(false);
    action();
  };

  const anchorTarget = (id: LandingAnchorId) =>
    inPageAnchors.includes(id) ? { hash: `#${id}` } : `/#${id}`;

  const ctaLabel = isAuthenticated
    ? t("home.hero.ctaGoPlatform")
    : t("home.hero.cta");
  const primaryAction = isAuthenticated ? onGoPlatform : onRegister;

  return (
    <>
      {/* Fixed rather than sticky, with a spacer: focusing a sticky control
        (the dialog hands focus back to the menu toggle) makes Chrome scroll the
        page to the control's unstuck position. */}
      <div aria-hidden="true" className="h-[68px] shrink-0" />
      <header
        data-testid="landing-nav"
        onBlur={(event) => {
          // Keyboard focus moving past the header would otherwise land on page
          // content hidden behind the open panel.
          if (menuOpen && !event.currentTarget.contains(event.relatedTarget)) {
            setMenuOpen(false);
          }
        }}
        className="fixed inset-x-0 top-0 z-40 border-b border-[hsl(var(--landing-line-soft))] bg-background/95 backdrop-blur"
      >
        <div
          ref={barRef}
          className="mx-auto flex h-[68px] max-w-[1180px] items-center gap-9 px-6 max-md:gap-2 md:max-lg:gap-4"
        >
          <Link
            to="/#top"
            aria-label={t("home.nav.home")}
            onClick={() => setMenuOpen(false)}
            className={`inline-flex min-h-11 min-w-11 shrink-0 items-center gap-2.5 rounded-md text-[19px] font-bold ${LANDING_FOCUS}`}
          >
            <LogoMark className="h-[30px] w-[30px] shrink-0" />
            {/* The wordmark gives way first on the narrowest phones, where a
                longer Start free label and the 44px toggle need the room. */}
            <span className="max-[379px]:sr-only">Cursopus</span>
          </Link>

          <nav aria-label={t("home.nav.main")} className="hidden gap-7 md:flex md:max-lg:gap-4">
            {LANDING_ANCHORS.map(({ id, labelKey }) => (
              <Link key={id} to={anchorTarget(id)} className={LANDING_LINK}>
                {t(labelKey)}
              </Link>
            ))}
          </nav>

          <div className="ml-auto hidden items-center gap-4 md:flex md:max-lg:gap-1.5">
            <LanguageSwitcher
              iconSize="sm"
              className="[@media(pointer:coarse)]:!h-11 [@media(pointer:coarse)]:!w-11"
            />
            <ThemeIconToggle />
            {!isAuthenticated && (
              <button
                ref={loginRef}
                type="button"
                onClick={onLogin}
                className={LANDING_LINK}
              >
                {t("home.nav.login")}
              </button>
            )}
            <Button
              ref={headerCtaRef}
              className={LANDING_HEADER_CTA}
              onClick={primaryAction}
            >
              {ctaLabel}
            </Button>
          </div>

          <Button
            data-testid="landing-mobile-cta"
            className={`${LANDING_HEADER_CTA} ml-auto min-w-0 max-[420px]:px-3 max-[420px]:text-sm md:hidden`}
            onClick={() => openFromMenu(primaryAction)}
          >
            {ctaLabel}
          </Button>
          <Button
            ref={menuToggleRef}
            data-testid="landing-menu-toggle"
            variant="ghost"
            size="icon"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label={
              menuOpen ? t("home.nav.closeMenu") : t("common.openMenu")
            }
            aria-expanded={menuOpen}
            aria-controls={MOBILE_MENU_ID}
            className="h-11 w-11 shrink-0 md:hidden"
          >
            {menuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>

        {/* Present in both states so the toggle's aria-controls resolves. */}
        <div
          id={MOBILE_MENU_ID}
          hidden={!menuOpen}
          className="max-h-[calc(100dvh-68px)] overflow-y-auto border-t border-[hsl(var(--landing-line-soft))] bg-background px-6 pb-6 pt-3 md:hidden"
        >
          {menuOpen && (
            <>
              <nav aria-label={t("home.nav.mobile")}>
                {LANDING_ANCHORS.map(({ id, labelKey }) => (
                  <Link
                    key={id}
                    to={anchorTarget(id)}
                    onClick={() => setMenuOpen(false)}
                    className={`flex min-h-11 items-center border-b border-[hsl(var(--landing-line-soft))] py-3 text-lg font-medium ${LANDING_FOCUS}`}
                  >
                    {t(labelKey)}
                  </Link>
                ))}
                {!isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => openFromMenu(onLogin)}
                    className={`flex min-h-11 w-full items-center border-b border-[hsl(var(--landing-line-soft))] py-3 text-left text-lg font-medium ${LANDING_FOCUS}`}
                  >
                    {t("home.nav.login")}
                  </button>
                )}
              </nav>
              <div
                role="group"
                aria-label={t("common.changeLanguage")}
                className="mt-4 flex gap-2"
              >
                {MOBILE_LANGUAGES.map(({ code, label }) => (
                  <button
                    key={code}
                    type="button"
                    lang={code}
                    aria-current={i18n.language === code ? "true" : undefined}
                    onClick={() => i18n.changeLanguage(code)}
                    className={cn(
                      "min-h-11 min-w-11 rounded-lg px-4 text-[15px]",
                      LANDING_FOCUS,
                      i18n.language === code
                        ? LANDING_CHIP_ACTIVE
                        : LANDING_CHIP_IDLE,
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <ThemeChoiceGroup className="mt-4" />
            </>
          )}
        </div>
      </header>
    </>
  );
}
