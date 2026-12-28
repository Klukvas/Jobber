import { useLocation, type Location } from "react-router-dom";
import { getAuthModalRoute } from "./authModalRoutes";

/**
 * The public page an auth modal is drawn over.
 *
 * A public page opens the modal by pushing `/login` (or `/register`) with its
 * own location in history state. The page then stays mounted underneath at
 * its scroll position, and closing goes Back to it, instead of the landing page
 * being swapped in behind the modal and the reader losing their place.
 */
const STATE_KEY = "authBackground";

/**
 * Which page load wrote the state. History state survives a reload, but a
 * reloaded `/login` is served the prerendered landing page with the modal, and
 * must keep showing it: only an entry pushed by this document draws over a page.
 */
const DOCUMENT_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

interface StoredBackground {
  readonly location: Location;
  readonly document: string;
}

export function authBackgroundState(
  location: Location,
): Record<string, StoredBackground> {
  const { pathname, search, hash, state, key } = location;
  return {
    [STATE_KEY]: {
      location: { pathname, search, hash, state, key },
      document: DOCUMENT_ID,
    },
  };
}

function isLocation(value: unknown): value is Location {
  if (typeof value !== "object" || value === null) return false;
  const { pathname, search, hash, key } = value as Record<string, unknown>;
  return (
    typeof pathname === "string" &&
    pathname.startsWith("/") &&
    typeof search === "string" &&
    typeof hash === "string" &&
    typeof key === "string"
  );
}

/** The page carried in `state`, or null when there is none to draw over. */
export function readAuthBackground(state: unknown): Location | null {
  if (typeof state !== "object" || state === null) return null;
  const stored: unknown = (state as Record<string, unknown>)[STATE_KEY];
  if (typeof stored !== "object" || stored === null) return null;
  const { location, document } = stored as Record<string, unknown>;
  if (document !== DOCUMENT_ID || !isLocation(location)) return null;
  // An auth route under an auth route would draw nothing at all.
  return getAuthModalRoute(location.pathname) ? null : location;
}

/** The page under the current auth route, or null when the landing page is. */
export function useAuthBackground(): Location | null {
  const location = useLocation();
  return getAuthModalRoute(location.pathname)
    ? readAuthBackground(location.state)
    : null;
}
