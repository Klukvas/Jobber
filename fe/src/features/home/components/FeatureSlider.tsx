import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { KeyboardEvent, TouchEvent } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { FeaturePicture } from "./FeaturePictures";
import {
  MIN_VISIBLE_RATIO,
  SLIDE_IDS,
  SLIDE_MS,
  nextSlide,
  shouldAutoplay,
  swipeDirection,
  type SlideId,
} from "../lib/sliderLogic";
import "./featureSlider.css";

export interface FeatureSliderProps {
  readonly isAuthenticated: boolean;
  readonly onRegister: () => void;
  readonly onGoPlatform: () => void;
  readonly freeCredits: number;
  readonly priceUsd: number;
}

interface SlideConfig {
  readonly pointCount: number;
  readonly moreHref?: string;
}

const SLIDES: Readonly<Record<SlideId, SlideConfig>> = {
  track: { pointCount: 3, moreHref: "/features/applications" },
  tailor: { pointCount: 3, moreHref: "/features/resume-tailoring" },
  write: { pointCount: 2, moreHref: "/features/cover-letters" },
  prepare: { pointCount: 2 },
};

const EXTRA_IDS = ["browser", "progress", "assistant"] as const;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";
const THRESHOLD_STEPS = 20;
// Includes exactly MIN_VISIBLE_RATIO so the 60% crossing always fires.
const OBSERVER_THRESHOLDS = Array.from(
  { length: THRESHOLD_STEPS + 1 },
  (_, step) => step / THRESHOLD_STEPS,
);

const subscribeNever = () => () => {};
const hasIntersectionObserver = () =>
  typeof IntersectionObserver !== "undefined";

interface TouchGesture {
  readonly id: number;
  readonly x: number;
  readonly y: number;
}

export function FeatureSlider({
  isAuthenticated,
  onRegister,
  onGoPlatform,
  freeCredits,
  priceUsd,
}: FeatureSliderProps) {
  const { t } = useTranslation();
  const [active, setActive] = useState<SlideId>("track");
  const [stopped, setStopped] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [touched, setTouched] = useState(false);
  const [visibleRatio, setVisibleRatio] = useState(0);
  const [documentVisible, setDocumentVisible] = useState(true);
  const observerAvailable = useSyncExternalStore(
    subscribeNever,
    hasIntersectionObserver,
    () => true,
  );
  const [reducedMotion, setReducedMotion] = useState(false);

  const regionRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Partial<Record<SlideId, HTMLButtonElement | null>>>(
    {},
  );
  const gestureRef = useRef<TouchGesture | null>(null);
  const activeTouchIdsRef = useRef(new Set<number>());
  const hadMultitouchRef = useRef(false);

  const isAutoplaying = shouldAutoplay({
    visibleRatio,
    documentVisible,
    observerAvailable,
    reducedMotion,
    stopped,
    hovered,
    focused,
    touched,
  });
  const isPlaying = !stopped && !reducedMotion && observerAvailable;

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const apply = (matches: boolean) => {
      setReducedMotion(matches);
      // Turning motion back on later must not silently restart rotation.
      if (matches) setStopped(true);
    };
    apply(query.matches);
    const onChange = (event: MediaQueryListEvent) => apply(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const region = regionRef.current;
    if (!region || !hasIntersectionObserver()) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const latest = entries[entries.length - 1];
        if (latest) setVisibleRatio(latest.intersectionRatio);
      },
      { threshold: OBSERVER_THRESHOLDS },
    );
    observer.observe(region);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sync = () => setDocumentVisible(document.visibilityState !== "hidden");
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  // A fresh timeout per eligible interval: leaving and re-entering a pause
  // condition always restarts a full SLIDE_MS on the current slide.
  useEffect(() => {
    if (!isAutoplaying) return;
    const timer = window.setTimeout(
      () => setActive((current) => nextSlide(current, 1)),
      SLIDE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [isAutoplaying, active]);

  // A finger that lands and lifts outside the slider mid-swipe sends nothing to
  // the slider itself, so watch the whole document while a gesture is live.
  useEffect(() => {
    const voidGestureOnSecondFinger = (event: globalThis.TouchEvent) => {
      if (gestureRef.current && event.touches.length > 1) {
        hadMultitouchRef.current = true;
      }
    };
    document.addEventListener("touchstart", voidGestureOnSecondFinger, {
      capture: true,
      passive: true,
    });
    return () =>
      document.removeEventListener("touchstart", voidGestureOnSecondFinger, {
        capture: true,
      });
  }, []);

  const selectManually = useCallback((id: SlideId, shouldFocus: boolean) => {
    setActive(id);
    setStopped(true);
    if (shouldFocus) tabRefs.current[id]?.focus();
  }, []);

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let target: SlideId | null = null;
    if (event.key === "ArrowRight") target = nextSlide(active, 1);
    else if (event.key === "ArrowLeft") target = nextSlide(active, -1);
    else if (event.key === "Home") target = SLIDE_IDS[0];
    else if (event.key === "End") target = SLIDE_IDS[SLIDE_IDS.length - 1];
    if (!target) return;
    event.preventDefault();
    selectManually(target, true);
  };

  // Pausing follows only the fingers that began inside the slider, because a
  // finger lifted elsewhere never reaches these handlers. A second finger
  // anywhere on the screen still voids the swipe: `event.touches` is global.
  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    for (const touch of Array.from(event.changedTouches)) {
      activeTouchIdsRef.current.add(touch.identifier);
    }
    setTouched(true);
    if (event.touches.length > 1) hadMultitouchRef.current = true;
    const [first] = Array.from(event.changedTouches);
    if (activeTouchIdsRef.current.size === 1 && first) {
      gestureRef.current = {
        id: first.identifier,
        x: first.clientX,
        y: first.clientY,
      };
    } else {
      gestureRef.current = null;
    }
  };

  const finishTouches = (event: TouchEvent<HTMLDivElement>, cancelled: boolean) => {
    const ids = activeTouchIdsRef.current;
    const gesture = gestureRef.current;
    const lifted = Array.from(event.changedTouches);
    for (const touch of lifted) ids.delete(touch.identifier);
    if (cancelled) gestureRef.current = null;
    if (ids.size > 0) return;
    setTouched(false);
    gestureRef.current = null;
    const wasMultitouch = hadMultitouchRef.current || event.touches.length > 0;
    hadMultitouchRef.current = false;
    const end = lifted.find((touch) => touch.identifier === gesture?.id);
    if (cancelled || wasMultitouch || !gesture || !end) return;
    const direction = swipeDirection(
      end.clientX - gesture.x,
      end.clientY - gesture.y,
    );
    if (direction !== 0) selectManually(nextSlide(active, direction), false);
  };

  const togglePlay = () => setStopped(isPlaying);

  const isPlayDisabled = !isPlaying && (reducedMotion || !observerAvailable);

  return (
    <section
      id="how-it-works"
      className="fs-section"
      aria-labelledby="features-title"
    >
      <div className="fs-wrap">
        <div className="fs-head">
          <h2 id="features-title">{t("home.tour.title")}</h2>
          <p>{t("home.tour.subtitle")}</p>
        </div>

        <div
          ref={regionRef}
          className={`fs-slider${isAutoplaying ? " fs-is-playing" : ""}`}
          style={{ "--fs-slide-ms": `${SLIDE_MS}ms` } as React.CSSProperties}
          role="region"
          aria-roledescription={t("home.tour.roleDescription")}
          aria-label={t("home.tour.label")}
          data-testid="feature-slider"
          data-min-visible-ratio={MIN_VISIBLE_RATIO}
          onPointerEnter={(event) =>
            event.pointerType !== "touch" && setHovered(true)
          }
          onPointerLeave={(event) =>
            event.pointerType !== "touch" && setHovered(false)
          }
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setFocused(false);
            }
          }}
          onTouchStart={handleTouchStart}
          onTouchEnd={(event) => finishTouches(event, false)}
          onTouchCancel={(event) => finishTouches(event, true)}
        >
          <div className="fs-controls">
            <div
              className="fs-tabs"
              role="tablist"
              aria-label={t("home.tour.tabsLabel")}
              onKeyDown={handleTabKeyDown}
            >
              {SLIDE_IDS.map((id) => {
                const isSelected = id === active;
                return (
                  <button
                    key={id}
                    ref={(node) => {
                      tabRefs.current[id] = node;
                    }}
                    id={`tab-${id}`}
                    type="button"
                    role="tab"
                    className="fs-tab"
                    aria-selected={isSelected}
                    aria-controls={`slide-${id}`}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => selectManually(id, false)}
                  >
                    <span>{t(`home.tour.${id}.tab`)}</span>
                    <span className="fs-tab-progress" aria-hidden="true" />
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="fs-play"
              data-testid="feature-play-toggle"
              data-state={isPlaying ? "playing" : "paused"}
              aria-label={t(
                isPlaying ? "home.tour.pauseLabel" : "home.tour.playLabel",
              )}
              disabled={isPlayDisabled}
              onClick={togglePlay}
            >
              <span className="fs-play-icon" aria-hidden="true" />
              <span className="fs-play-labels" aria-hidden="true">
                <span className={isPlaying ? "" : "fs-label-hidden"}>
                  {t("home.tour.pause")}
                </span>
                <span className={isPlaying ? "fs-label-hidden" : ""}>
                  {t("home.tour.play")}
                </span>
              </span>
            </button>
          </div>

          <div className="fs-stage" data-testid="feature-stage">
            {SLIDE_IDS.map((id) => (
              <SlidePanel key={id} id={id} isActive={id === active} />
            ))}
          </div>
        </div>

        <div className="fs-cta" data-testid="tour-cta">
          <button
            type="button"
            className="fs-btn"
            onClick={isAuthenticated ? onGoPlatform : onRegister}
          >
            {t(isAuthenticated ? "home.hero.ctaGoPlatform" : "home.hero.cta")}
          </button>
          <p className="fs-price-line">
            <Trans
              i18nKey="home.tour.priceLine"
              values={{
                freeCredits,
                proLink: t("home.hero.proLink", { price: priceUsd }),
              }}
              components={[<Link to="/#pricing" />]}
            />
          </p>
        </div>

        <div className="fs-extras" data-testid="landing-extras">
          <h3>{t("home.extras.title")}</h3>
          <ul>
            {EXTRA_IDS.map((id) => (
              <li key={id}>
                <b>{t(`home.extras.${id}.title`)}</b>
                <span>{t(`home.extras.${id}.description`)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

function SlidePanel({
  id,
  isActive,
}: {
  readonly id: SlideId;
  readonly isActive: boolean;
}) {
  const { t } = useTranslation();
  const { pointCount, moreHref } = SLIDES[id];
  const points = Array.from({ length: pointCount }, (_, index) => index + 1);

  return (
    <div
      id={`slide-${id}`}
      role="tabpanel"
      aria-labelledby={`tab-${id}`}
      aria-hidden={!isActive}
      inert={!isActive}
      tabIndex={isActive ? 0 : -1}
      className={`fs-panel${isActive ? " fs-active" : ""}`}
      data-testid={`feature-panel-${id}`}
    >
      <div className="fs-copy" data-testid="feature-copy">
        <h3>{t(`home.tour.${id}.title`)}</h3>
        <p>{t(`home.tour.${id}.description`)}</p>
        <ul>
          {points.map((point) => (
            <li key={point}>{t(`home.tour.${id}.point${point}`)}</li>
          ))}
        </ul>
        {moreHref && <Link to={moreHref}>{t(`home.tour.${id}.more`)}</Link>}
      </div>
      <FeaturePicture slide={id} />
    </div>
  );
}
