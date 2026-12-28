import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import {
  applyConsent,
  getStoredConsent,
  isAnalyticsConfigured,
  CONSENT_RESET_EVENT,
  type CookieConsent as Consent,
} from "@/shared/lib/consent";
import { LANDING_FOCUS } from "@/features/home/lib/publicStyles";
import { BOTTOM_INSET_VAR } from "@/shared/lib/scrollToSection";
import { FEATURES } from "@/shared/lib/features";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";

// Gap between the card and the viewport edge — matches the strip's p-4.
const BANNER_GUTTER_PX = 16;

/**
 * Shared shape of the two consent buttons: a 44px tap target on phones, the
 * compact 36px pointer density from `sm` up. They share everything but their
 * colours, so the sizing cannot drift between "accept" and "essential only".
 */
const CONSENT_BUTTON_BASE =
  "inline-flex min-h-11 flex-1 items-center justify-center rounded-md px-3 py-2 text-sm transition-colors " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 " +
  "sm:flex-none";

/** Compact pointer density from `sm` up. Flow placement is phone/touch-sized and keeps 44px. */
const COMPACT_BUTTON_HEIGHT = " sm:min-h-9 [@media(pointer:coarse)]:min-h-11";

const PHONE_QUERY = "(max-width: 767px)";

export interface CookieConsentProps {
  /** `flow` renders inside `portalTarget` instead of fixed to the viewport. */
  readonly placement?: "fixed" | "flow";
  readonly portalTarget?: HTMLElement | null;
}

// Mounted outside the router (next to Toaster), so the privacy link is a plain
// <a>, not a router Link.
export function CookieConsent({
  placement = "fixed",
  portalTarget = null,
}: CookieConsentProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(() => getStoredConsent() === null);
  // Counts footer resets so a flow banner can be scrolled to even when it was
  // already visible (the state above would not change).
  const [resetCount, setResetCount] = useState(0);
  const handledResetCount = useRef(0);
  const cardRef = useRef<HTMLDivElement>(null);
  const isFixed = placement === "fixed";

  useEffect(() => {
    // Footer "Cookie settings" (resetConsent) re-opens the banner.
    const reopen = () => {
      setVisible(true);
      setResetCount((count) => count + 1);
    };
    window.addEventListener(CONSENT_RESET_EVENT, reopen);
    return () => window.removeEventListener(CONSENT_RESET_EVENT, reopen);
  }, []);

  // A banner that sits in the page flow is not on screen just because it is
  // visible: the footer reset has to bring it into view. Not on a first visit.
  useEffect(() => {
    // A reset answered while fixed is already on screen; it must not scroll
    // the page later, when the banner moves into the Home flow.
    if (isFixed) {
      handledResetCount.current = resetCount;
      return;
    }
    if (!visible || !portalTarget) return;
    if (resetCount === handledResetCount.current) return;
    handledResetCount.current = resetCount;
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    cardRef.current?.scrollIntoView?.({
      block: "center",
      behavior: reduceMotion ? "auto" : "smooth",
    });
    // Keyboard users pressed a footer button: their next Tab should continue
    // from the banner, not from the footer they left.
    cardRef.current?.focus({ preventScroll: true });
  }, [isFixed, visible, portalTarget, resetCount]);

  // The banner is fixed to the bottom, so it covers the last stripe of the
  // viewport. Two separate problems come out of that, and both are handled
  // here:
  //
  //  1. The end of the document is unreachable — fixed by padding the body, so
  //     the footer can still be scrolled above the banner.
  //  2. A jump into the *middle* of the page lands content in the covered
  //     stripe. Padding cannot help there, so the height is also published as
  //     a CSS variable and `scrollToSection` scrolls clear of it. The same
  //     variable drives `scroll-padding-bottom`, which covers the scrolls the
  //     browser performs on its own (native `#hash`, focus, scroll-into-view).
  //
  // Measured rather than hard-coded: the card grows to two or three lines in
  // Russian and Ukrainian and on narrow screens.
  useEffect(() => {
    if (!visible || !isFixed) return;
    const card = cardRef.current;
    if (!card) return;

    // Captured, not assumed empty: another feature may already be padding the
    // body, and clearing it outright would silently undo that.
    const root = document.documentElement;
    const previousPaddingBottom = document.body.style.paddingBottom;
    const previousInset = root.style.getPropertyValue(BOTTOM_INSET_VAR);

    const reserveSpace = () => {
      const inset = card.offsetHeight + BANNER_GUTTER_PX * 2;
      document.body.style.paddingBottom = `${inset}px`;
      root.style.setProperty(BOTTOM_INSET_VAR, `${inset}px`);
    };
    reserveSpace();

    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(reserveSpace);
    observer?.observe(card);
    window.addEventListener("resize", reserveSpace);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", reserveSpace);
      document.body.style.paddingBottom = previousPaddingBottom;
      if (previousInset) {
        root.style.setProperty(BOTTOM_INSET_VAR, previousInset);
      } else {
        root.style.removeProperty(BOTTOM_INSET_VAR);
      }
    };
  }, [visible, isFixed]);

  if (!visible) return null;
  // Flow placement without its slot yet: wait rather than flash a fixed card.
  if (!isFixed && !portalTarget) return null;

  const choose = (consent: Consent) => {
    applyConsent(consent);
    setVisible(false);
  };

  const buttonBase = isFixed
    ? CONSENT_BUTTON_BASE + COMPACT_BUTTON_HEIGHT
    : CONSENT_BUTTON_BASE;

  const card = (
    <div
      ref={cardRef}
      role="region"
      aria-label={t("cookieConsent.ariaLabel")}
      data-testid="cookie-consent"
      data-placement={placement}
      tabIndex={isFixed ? undefined : -1}
      className="pointer-events-auto mx-auto flex max-w-3xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex-col gap-3 rounded-lg border bg-card p-4 text-card-foreground shadow-lg sm:flex-row sm:items-center"
    >
      <p className="flex-1 text-sm text-muted-foreground">
        {/* Only promise the trackers this build actually ships with — the
              analytics keys are environment-specific and are frequently absent. */}
        {/* Likewise, only mention payments while checkout is switched on. */}
        {isAnalyticsConfigured()
          ? t(
              FEATURES.PAYMENTS
                ? "cookieConsent.message"
                : "cookieConsent.messageNoPayments",
            )
          : t(
              FEATURES.PAYMENTS
                ? "cookieConsent.messageEssentialOnly"
                : "cookieConsent.messageEssentialOnlyNoPayments",
            )}{" "}
        <a
          href="/privacy"
          className={`rounded-sm text-primary-ink underline ${LANDING_FOCUS}`}
        >
          {t("cookieConsent.privacyLink")}
        </a>
      </p>
      <div className="flex flex-wrap gap-2">
        {/* 44px tall on phones, the compact 36px from `sm` up. These two are
              the only way to answer a banner that covers the bottom of the
              screen, and at 36px they were under the minimum a thumb can hit.
              `flex-1` on the narrowest layout keeps the pair on one row inside
              375px instead of overflowing the card. */}
        <button
          type="button"
          onClick={() => choose("essential")}
          className={buttonBase + " border hover:bg-accent"}
        >
          {t("cookieConsent.essentialOnly")}
        </button>
        <button
          type="button"
          onClick={() => choose("accepted")}
          className={
            buttonBase +
            " bg-primary font-medium text-primary-foreground hover:bg-primary/90"
          }
        >
          {t("cookieConsent.acceptAll")}
        </button>
      </div>
    </div>
  );

  if (!isFixed && portalTarget) {
    return createPortal(
      <div className="mx-auto max-w-[1180px] px-6 pb-8">{card}</div>,
      portalTarget,
    );
  }

  return (
    // pointer-events-none on the full-width strip: only the card itself may
    // swallow clicks, or the transparent gutters block the support button
    // and footer links underneath.
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 p-4">
      {card}
    </div>
  );
}

const SlotContext = createContext<(element: HTMLElement | null) => void>(
  () => {},
);

export interface ConsentHostProps {
  readonly children: ReactNode;
  readonly homeSurface: boolean;
  readonly print: boolean;
}

/**
 * Owns the single consent banner. On a phone-sized Home the banner is placed
 * in the page flow, in the slot Home registers right after the hero; anywhere
 * else it stays fixed to the viewport. Stays mounted across route changes so
 * the choice state is not lost.
 */
export function ConsentHost({
  children,
  homeSurface,
  print,
}: ConsentHostProps) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const inFlow = homeSurface && isPhone;

  return (
    <SlotContext.Provider value={setSlot}>
      {children}
      {!print && (
        <CookieConsent
          placement={inFlow ? "flow" : "fixed"}
          portalTarget={inFlow ? slot : null}
        />
      )}
    </SlotContext.Provider>
  );
}

/** Where Home wants the phone-sized consent banner. Empty until it is used. */
export function HomeConsentSlot() {
  const register = useContext(SlotContext);
  const ref = useCallback(
    (element: HTMLDivElement | null) => register(element),
    [register],
  );
  return <div id="home-consent-slot" ref={ref} />;
}
