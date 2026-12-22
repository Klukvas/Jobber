import {
  useState,
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Sun,
  Moon,
  Menu,
  X,
  ChevronDown,
  ListChecks,
  LayoutList,
  FileText,
  Mail,
} from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { LogoMark } from "@/shared/ui/Logo";
import { LanguageSwitcher } from "@/shared/ui/LanguageSwitcher";
import { useThemeStore } from "@/stores/themeStore";
import { TOP_INSET_VAR, scrollToSection } from "@/shared/lib/scrollToSection";
import { TAP_TARGET_ICON } from "@/shared/ui/tapTarget";
import { LANDING_CTA_CLASS } from "./HeroSection";

interface HomeNavbarProps {
  readonly isAuthenticated: boolean;
  readonly onLogin: () => void;
  readonly onRegister: () => void;
  readonly onGoPlatform: () => void;
  readonly darkHero?: boolean;
  /** `landing` is the light Home header; every other page keeps `default`. */
  readonly variant?: "default" | "landing";
}

/**
 * Icon-only controls measured 36x36 from `sm` up — including at 768px, where
 * this navbar is still being driven by a finger. The shared constant grows the
 * hit box to 44x44 up to `lg` and absorbs the extra into a negative margin, so
 * the cluster occupies exactly the space it did before.
 */
const TOUCH_ICON_SIZE = TAP_TARGET_ICON;

/** Same floor for the stacked rows of the mobile menu, which were 32-36px. */
const TOUCH_ROW_HEIGHT = "min-h-11";

/**
 * The 44px floor for the navbar's own text buttons — Login, Register, "Go to
 * platform". They are already 44 below `sm` through the button scale, and 36
 * above it, which left 768px short. Absorbed into `py-3` like everything else
 * in this row, so only the hit area changes.
 */
const TOUCH_ROW_BUTTON = "sm:-my-1 sm:min-h-11 lg:my-0 lg:min-h-0";

/**
 * A 44px-tall target for a control that renders as plain text in the navbar
 * row: the brand link, and the nav links that appear from `md` up.
 *
 * At exactly 768px the layout swaps the 44x44 hamburger for this row of links,
 * and they measured 20px high and 26-27px wide — "FAQ" and "Blog" are simply
 * short words — under the 24px WCAG 2.5.8 requires, let alone the 44 in each
 * direction a finger wants on a screen that is still touch-sized.
 *
 * Both axes are bought the same way. A bare `min-h-11`/`min-w-11` would push
 * the navbar 8px taller and shove every neighbour sideways, because the row's
 * height comes from the 36px buttons beside these links and its width is
 * already nearly full at 768px in the longer languages; the equal negative
 * margins let the grown box overflow into the row's own `py-3` padding and
 * `gap-6` instead. The hit area a finger gets is 44x44, the layout is the one
 * that was drawn.
 */
const TOUCH_INLINE_TARGET =
  "flex min-h-11 min-w-11 items-center justify-center -mx-2 -my-1 px-2";

/** The mobile menu the hamburger opens, named so it can point `aria-controls` at it. */
const MOBILE_MENU_ID = "home-mobile-menu";

/** The features dropdown, named for its own button's `aria-controls`. */
const FEATURES_MENU_ID = "features-dropdown";

const FEATURE_LINKS = [
  {
    key: "resumeTailoring",
    to: "/features/resume-tailoring",
    Icon: ListChecks,
  },
  { key: "applications", to: "/features/applications", Icon: LayoutList },
  { key: "resumeBuilder", to: "/features/resume-builder", Icon: FileText },
  { key: "coverLetters", to: "/features/cover-letters", Icon: Mail },
] as const;

/**
 * Publishes the header row's measured height as the top inset, so anchor
 * scrolling lands a section below the header and the browser's own scrolling
 * (native #hash jumps, focus moves) gets the same clearance.
 *
 * What is measured is the *row*, not the whole `<nav>`: an expanded mobile
 * menu is a panel inside the same element, and every navigation that uses the
 * inset collapses it first, so publishing its open height would align targets
 * against a header that is already gone by the time the scroll runs.
 */
function useTopInset(barRef: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;

    const root = document.documentElement;
    const previous = root.style.getPropertyValue(TOP_INSET_VAR);

    const publishHeight = () => {
      root.style.setProperty(TOP_INSET_VAR, `${bar.offsetHeight}px`);
    };
    publishHeight();

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(publishHeight);
    observer?.observe(bar);
    window.addEventListener("resize", publishHeight);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", publishHeight);
      if (previous) {
        root.style.setProperty(TOP_INSET_VAR, previous);
      } else {
        root.style.removeProperty(TOP_INSET_VAR);
      }
    };
  }, [barRef]);
}

const LANDING_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const LANDING_LINK =
  `inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-base text-[hsl(var(--landing-ink-secondary))] ` +
  `transition-colors hover:text-foreground ${LANDING_FOCUS}`;

const LANDING_HEADER_CTA = `${LANDING_CTA_CLASS} min-h-11 px-4 text-[15px] max-[560px]:w-auto`;

const LANDING_ANCHORS = [
  { id: "how-it-works", labelKey: "home.nav.features" },
  { id: "pricing", labelKey: "home.nav.pricing" },
  { id: "faq", labelKey: "home.nav.faq" },
] as const;

// Inline in the mobile menu: a dropdown would be clipped by the scrolling panel.
const MOBILE_LANGUAGES = [
  { code: "en", label: "EN" },
  { code: "ru", label: "RU" },
  { code: "uk", label: "UK" },
] as const;

function LandingNavbar({
  isAuthenticated,
  onLogin,
  onRegister,
  onGoPlatform,
}: Omit<HomeNavbarProps, "variant" | "darkHero">) {
  const { t, i18n } = useTranslation();
  const [menuOpen, setMenuOpen] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  useTopInset(barRef);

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

  const openFromMobileCta = (action: () => void) => {
    menuToggleRef.current?.focus({ preventScroll: true });
    setMenuOpen(false);
    action();
  };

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
          className="mx-auto flex h-[68px] max-w-[1180px] items-center gap-9 px-6 max-md:gap-2 max-[420px]:px-4"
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

          <nav aria-label={t("home.nav.main")} className="hidden gap-7 md:flex">
            {LANDING_ANCHORS.map(({ id, labelKey }) => (
              <Link key={id} to={`/#${id}`} className={LANDING_LINK}>
                {t(labelKey)}
              </Link>
            ))}
          </nav>

          <div className="ml-auto hidden items-center gap-4 md:flex">
            <LanguageSwitcher
              iconSize="sm"
              className="[@media(pointer:coarse)]:!h-11 [@media(pointer:coarse)]:!w-11"
            />
            {!isAuthenticated && (
              <button type="button" onClick={onLogin} className={LANDING_LINK}>
                {t("home.nav.login")}
              </button>
            )}
            <Button className={LANDING_HEADER_CTA} onClick={primaryAction}>
              {ctaLabel}
            </Button>
          </div>

          <Button
            data-testid="landing-mobile-cta"
            className={`${LANDING_HEADER_CTA} ml-auto min-w-0 max-[420px]:px-3 max-[420px]:text-sm md:hidden`}
            onClick={() => openFromMobileCta(primaryAction)}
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
                    to={`/#${id}`}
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
                    className={`min-h-11 min-w-11 rounded-lg px-4 text-[15px] ${LANDING_FOCUS} ${
                      i18n.language === code
                        ? "bg-[hsl(var(--landing-lime-tint))] font-semibold"
                        : "shadow-[inset_0_0_0_1px_hsl(var(--border))]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </header>
    </>
  );
}

export function HomeNavbar(props: HomeNavbarProps) {
  if (props.variant === "landing") {
    return (
      <LandingNavbar
        isAuthenticated={props.isAuthenticated}
        onLogin={props.onLogin}
        onRegister={props.onRegister}
        onGoPlatform={props.onGoPlatform}
      />
    );
  }
  return <DefaultNavbar {...props} />;
}

function DefaultNavbar({
  isAuthenticated,
  onLogin,
  onRegister,
  onGoPlatform,
  darkHero = false,
}: HomeNavbarProps) {
  const { t } = useTranslation();
  const { theme, toggleTheme } = useThemeStore();
  const location = useLocation();
  const navigate = useNavigate();
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [featuresOpen, setFeaturesOpen] = useState(false);
  const featuresRef = useRef<HTMLDivElement>(null);
  const featuresTrigger = useRef<HTMLButtonElement>(null);
  const initialFeatureIndex = useRef(0);
  const navBarRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (featuresOpen)
      featuresRef.current
        ?.querySelectorAll<HTMLElement>('[role="menuitem"]')
        .item(initialFeatureIndex.current)
        ?.focus();
  }, [featuresOpen]);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useTopInset(navBarRef);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        featuresRef.current &&
        !featuresRef.current.contains(e.target as Node)
      ) {
        setFeaturesOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Escape closes the mobile menu, wherever focus is (the desktop Features
  // dropdown handles it on its own button).
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  const scrollTo = (id: string) => {
    setMobileMenuOpen(false);
    if (location.pathname === "/") {
      scrollToSection(id);
    } else {
      navigate(`/#${id}`);
    }
  };

  const handleLinkClick = () => {
    setMobileMenuOpen(false);
  };

  // When the hero is dark and we haven't scrolled yet, use white text
  const onDark = darkHero && !scrolled && !mobileMenuOpen;
  const linkCls = onDark
    ? `${TOUCH_INLINE_TARGET} text-sm text-white/70 transition-colors hover:text-white`
    : `${TOUCH_INLINE_TARGET} text-sm text-muted-foreground transition-colors hover:text-foreground`;

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-40 transition-all duration-300 ${
        scrolled || mobileMenuOpen
          ? "bg-background/95 backdrop-blur-md border-b shadow-sm"
          : "bg-transparent"
      }`}
    >
      <div
        ref={navBarRef}
        className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3"
      >
        {/* 28px of glyph and text on a phone. The same 44px floor as the
            links, absorbed the same way so the navbar keeps its height. */}
        <Link to="/" className={`${TOUCH_INLINE_TARGET} gap-2`}>
          <LogoMark className="h-7 w-7" />
          <span className={`text-xl font-bold ${onDark ? "text-white" : ""}`}>
            Cursopus
          </span>
        </Link>

        <div className="hidden items-center gap-6 md:flex">
          {/* Features dropdown */}
          <div
            ref={featuresRef}
            className="relative"
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget))
                setFeaturesOpen(false);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                setFeaturesOpen(false);
                featuresTrigger.current?.focus();
                return;
              }
              if (event.target === featuresTrigger.current) return;
              const items = Array.from(
                event.currentTarget.querySelectorAll<HTMLElement>(
                  '[role="menuitem"]',
                ),
              );
              const index = items.indexOf(
                document.activeElement as HTMLElement,
              );
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? items.length - 1
                    : event.key === "ArrowDown"
                      ? (index + 1) % items.length
                      : event.key === "ArrowUp"
                        ? (index - 1 + items.length) % items.length
                        : null;
              if (next !== null) {
                event.preventDefault();
                items[next]?.focus();
              }
            }}
          >
            <button
              type="button"
              ref={featuresTrigger}
              onClick={() => {
                initialFeatureIndex.current = 0;
                setFeaturesOpen((prev) => !prev);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                  event.preventDefault();
                  initialFeatureIndex.current =
                    event.key === "ArrowUp" ? FEATURE_LINKS.length - 1 : 0;
                  if (featuresOpen)
                    featuresRef.current
                      ?.querySelectorAll<HTMLElement>('[role="menuitem"]')
                      .item(initialFeatureIndex.current)
                      ?.focus();
                  else setFeaturesOpen(true);
                }
              }}
              aria-expanded={featuresOpen}
              aria-haspopup="menu"
              aria-controls={FEATURES_MENU_ID}
              className={`gap-1 ${linkCls}`}
            >
              {t("home.nav.features")}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-200 ${featuresOpen ? "rotate-180" : ""}`}
              />
            </button>

            {/* Present in both states for the same reason as the mobile menu
                below: the button names this element, and a name that resolves
                to nothing is no name at all. */}
            <div
              id={FEATURES_MENU_ID}
              role="menu"
              hidden={!featuresOpen}
              className="absolute left-1/2 top-full mt-2 w-56 -translate-x-1/2 overflow-hidden rounded-xl border bg-background/95 shadow-lg backdrop-blur-md"
            >
              {featuresOpen &&
                FEATURE_LINKS.map(({ key, to, Icon }) => (
                  <Link
                    key={key}
                    to={to}
                    role="menuitem"
                    tabIndex={-1}
                    onClick={() => setFeaturesOpen(false)}
                    className="flex items-center gap-3 px-4 py-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <Icon className="h-4 w-4 shrink-0 text-primary-ink" />
                    {t(`home.features.${key}.title`)}
                  </Link>
                ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => scrollTo("how-it-works")}
            className={linkCls}
          >
            {t("home.nav.howItWorks")}
          </button>
          <button
            type="button"
            onClick={() => scrollTo("pricing")}
            className={linkCls}
          >
            {t("home.nav.pricing")}
          </button>
          <button
            type="button"
            onClick={() => scrollTo("faq")}
            className={linkCls}
          >
            {t("home.nav.faq")}
          </button>
          <Link to="/blog" className={linkCls}>
            {t("blog.title")}
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher
            iconSize="sm"
            className={
              onDark
                ? "text-white/70 hover:text-white hover:bg-white/10"
                : undefined
            }
          />
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={
              theme === "light"
                ? t("settings.switchToDark")
                : t("settings.switchToLight")
            }
            className={
              onDark
                ? `${TOUCH_ICON_SIZE} text-white/70 hover:text-white hover:bg-white/10`
                : TOUCH_ICON_SIZE
            }
          >
            {theme === "light" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </Button>
          {isAuthenticated ? (
            <Button
              size="sm"
              onClick={onGoPlatform}
              className={`hidden sm:inline-flex ${TOUCH_ROW_BUTTON}`}
            >
              {t("home.hero.ctaGoPlatform")}
            </Button>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={onLogin}
                className={
                  onDark
                    ? `hidden md:inline-flex ${TOUCH_ROW_BUTTON} text-white/70 hover:text-white hover:bg-white/10`
                    : `hidden md:inline-flex ${TOUCH_ROW_BUTTON}`
                }
              >
                {t("auth.login")}
              </Button>
              <Button
                size="sm"
                onClick={onRegister}
                className={`hidden md:inline-flex ${TOUCH_ROW_BUTTON}`}
              >
                {t("auth.register")}
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={
              mobileMenuOpen ? t("common.close") : t("common.openMenu")
            }
            // A disclosure button, so it has to say what it controls and
            // whether that thing is open — the label alone left assistive tech
            // to guess from an icon. The panel below stays in the DOM in both
            // states so this IDREF always resolves; a name that points at
            // nothing is the same to a screen reader as no name at all.
            aria-expanded={mobileMenuOpen}
            aria-controls={MOBILE_MENU_ID}
            className={
              onDark
                ? `${TOUCH_ICON_SIZE} md:hidden text-white/70 hover:text-white hover:bg-white/10`
                : `${TOUCH_ICON_SIZE} md:hidden`
            }
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </Button>
        </div>
      </div>

      {/* Rendered in both states, hidden rather than unmounted, so the
          hamburger's `aria-controls` resolves while the menu is collapsed. The
          rows themselves are still mounted only when open — `hidden` already
          takes the panel out of the layout, the tab order and the
          accessibility tree. */}
      <div
        id={MOBILE_MENU_ID}
        hidden={!mobileMenuOpen}
        className="border-t bg-background/95 backdrop-blur-md px-4 pb-4 md:hidden"
      >
        {mobileMenuOpen && (
          <div className="flex flex-col gap-1 pt-2">
            {/* Features group in mobile */}
            <div className="rounded-md px-3 py-2">
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground/60">
                {t("home.nav.features")}
              </p>
              <div className="flex flex-col gap-0.5">
                {FEATURE_LINKS.map(({ key, to, Icon }) => (
                  <Link
                    key={key}
                    to={to}
                    onClick={handleLinkClick}
                    className={`flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${TOUCH_ROW_HEIGHT}`}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-primary-ink" />
                    {t(`home.features.${key}.title`)}
                  </Link>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => scrollTo("how-it-works")}
              className={`flex items-center rounded-md px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${TOUCH_ROW_HEIGHT}`}
            >
              {t("home.nav.howItWorks")}
            </button>
            <button
              type="button"
              onClick={() => scrollTo("pricing")}
              className={`flex items-center rounded-md px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${TOUCH_ROW_HEIGHT}`}
            >
              {t("home.nav.pricing")}
            </button>
            <button
              type="button"
              onClick={() => scrollTo("faq")}
              className={`flex items-center rounded-md px-3 py-2 text-left text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${TOUCH_ROW_HEIGHT}`}
            >
              {t("home.nav.faq")}
            </button>
            <Link
              to="/blog"
              onClick={handleLinkClick}
              className={`flex items-center rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground ${TOUCH_ROW_HEIGHT}`}
            >
              {t("blog.title")}
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t pt-3">
              {isAuthenticated ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onGoPlatform();
                  }}
                  className="w-full justify-center"
                >
                  {t("home.hero.ctaGoPlatform")}
                </Button>
              ) : (
                <>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onLogin();
                    }}
                    className="w-full justify-center"
                  >
                    {t("auth.login")}
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onRegister();
                    }}
                    className="w-full justify-center"
                  >
                    {t("auth.register")}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
