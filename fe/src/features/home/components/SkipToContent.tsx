import type { MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/shared/lib/utils";
import { LANDING_FOCUS } from "../lib/publicStyles";

/** The id of a public page's `<main>`, where the skip link sends focus. */
export const MAIN_CONTENT_ID = "main-content";

interface SkipToContentProps {
  /** The `<main>` to land on; it needs `tabIndex={-1}` to take focus. */
  readonly targetId?: string;
}

/**
 * The first Tab stop on a public page: past the navbar, straight to the
 * content. Hidden until it has focus, so mouse users and screenshots never
 * see it.
 */
export function SkipToContent({
  targetId = MAIN_CONTENT_ID,
}: SkipToContentProps) {
  const { t } = useTranslation();

  // Focus moves by hand rather than by following the hash: the router would
  // take `#main-content` for an in-page anchor and change the URL.
  const skip = (event: MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById(targetId);
    if (!target) return;
    event.preventDefault();
    target.focus();
  };

  return (
    <a
      href={`#${targetId}`}
      onClick={skip}
      className={cn(
        "sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50",
        "focus:rounded-md focus:bg-background focus:px-4 focus:py-2.5",
        "focus:text-base focus:font-semibold focus:text-foreground focus:shadow-lg",
        LANDING_FOCUS,
      )}
    >
      {t("skipToContent")}
    </a>
  );
}
