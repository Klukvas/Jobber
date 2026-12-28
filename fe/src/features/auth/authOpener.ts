/**
 * Which public-page navbar control opened an auth modal.
 *
 * Opening the modal from a public page (pricing, docs, blog) swaps that page
 * for the landing page, and closing it builds the public page again, so the
 * dialog's own focus return finds its opener detached. The opener travels in
 * history state instead: out with the open, back with the close, and the
 * rebuilt page hands focus to the matching control.
 */
export type AuthOpener = "login" | "register";

const STATE_KEY = "authOpener";

export function authOpenerState(opener: AuthOpener): Record<string, AuthOpener> {
  return { [STATE_KEY]: opener };
}

/** The opener carried in `location.state`, or null for anything else. */
export function readAuthOpener(state: unknown): AuthOpener | null {
  if (typeof state !== "object" || state === null) return null;
  const value: unknown = (state as Record<string, unknown>)[STATE_KEY];
  return value === "login" || value === "register" ? value : null;
}

/**
 * `state` without the opener, for replacing the entry once it has been used:
 * history keeps state across reloads and Back, and a revisit must not move
 * focus with no modal involved. Null when nothing else was carried.
 */
export function withoutAuthOpener(state: unknown): unknown {
  if (typeof state !== "object" || state === null) return state;
  const rest = Object.fromEntries(
    Object.entries(state).filter(([key]) => key !== STATE_KEY),
  );
  return Object.keys(rest).length > 0 ? rest : null;
}
