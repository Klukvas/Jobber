export const SLIDE_IDS = ["track", "tailor", "write", "prepare"] as const;

export type SlideId = (typeof SLIDE_IDS)[number];

export const SLIDE_MS = 8000;
export const MIN_VISIBLE_RATIO = 0.6;
export const SWIPE_MIN_PX = 50;
const SWIPE_DOMINANCE = 1.5;

export function nextSlide(current: SlideId, direction: -1 | 1): SlideId {
  const index = SLIDE_IDS.indexOf(current);
  const count = SLIDE_IDS.length;
  return SLIDE_IDS[(index + direction + count) % count];
}

/**
 * Maps a finished touch gesture to a slide direction. A swipe left (negative
 * dx) shows the next slide. Anything short or mostly vertical is a scroll.
 */
export function swipeDirection(dx: number, dy: number): -1 | 0 | 1 {
  const horizontal = Math.abs(dx);
  const isDeliberate =
    horizontal > SWIPE_MIN_PX && horizontal > SWIPE_DOMINANCE * Math.abs(dy);
  if (!isDeliberate) return 0;
  return dx < 0 ? 1 : -1;
}

export interface AutoplayState {
  readonly visibleRatio: number;
  readonly documentVisible: boolean;
  readonly observerAvailable: boolean;
  readonly reducedMotion: boolean;
  readonly stopped: boolean;
  readonly hovered: boolean;
  readonly focused: boolean;
  readonly touched: boolean;
}

export function shouldAutoplay(state: AutoplayState): boolean {
  return (
    state.observerAvailable &&
    !state.reducedMotion &&
    !state.stopped &&
    state.documentVisible &&
    state.visibleRatio >= MIN_VISIBLE_RATIO &&
    !state.hovered &&
    !state.focused &&
    !state.touched
  );
}
