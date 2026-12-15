import { useEffect, useRef } from "react";
import { isTabSessionCurrent } from "@/shared/lib/sessionGeneration";
import { sessionSignal } from "@/shared/lib/sessionLifetime";

type Resource = "jobs" | "resumes" | "resume_builders" | "cover_letters" | "ai" | "mcp" | "tailoring";

export function usePaywallViewed(resource: Resource, visible: boolean) {
  const reported = useRef<Resource | null>(null);
  useEffect(() => {
    if (!visible) {
      reported.current = null;
      return;
    }
    if (reported.current === resource || !isTabSessionCurrent()) return;
    reported.current = resource;
    // A best-effort impression must never trigger a session refresh or redirect.
    const base = import.meta.env.VITE_API_BASE_URL || "/api/v1";
    void fetch(`${base.replace(/\/$/, "")}/events/paywall`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resource }),
      signal: sessionSignal(),
    }).catch(() => undefined);
  }, [resource, visible]);
}
