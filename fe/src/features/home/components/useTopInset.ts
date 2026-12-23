import { useEffect, type RefObject } from "react";
import { TOP_INSET_VAR } from "@/shared/lib/scrollToSection";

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
export function useTopInset(barRef: RefObject<HTMLDivElement | null>) {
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
