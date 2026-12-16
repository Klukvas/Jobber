import { useMemo, useSyncExternalStore } from "react";
import { z } from "zod";
import { TAILOR_ONBOARDING_SINCE } from "@/shared/lib/features";

const createdAt = z.iso.datetime({ offset: true });
export function isEligibleSignup(user?: { created_at?: string } | null) {
  const date = createdAt.safeParse(user?.created_at);
  return (
    date.success && Date.parse(date.data) >= Date.parse(TAILOR_ONBOARDING_SINCE)
  );
}

const schema = z
  .object({
    status: z.enum(["active", "handedOff", "done", "skipped"]),
    step: z.union([z.literal(1), z.literal(2)]),
    builderId: z.string().min(1).optional(),
    jobId: z.string().min(1).optional(),
    autostartUsed: z.boolean().optional(),
  })
  .strict()
  .refine(
    (s) =>
      (s.step === 1 || !!s.builderId) &&
      (!s.jobId || s.step === 2) &&
      (!s.autostartUsed || !!s.jobId) &&
      (!(s.status === "handedOff" || s.status === "done") || !!s.jobId),
  );
type State = z.infer<typeof schema>;
const initial: State = { status: "active", step: 1 };

function decode(raw: string | null): State {
  try {
    return schema.safeParse(JSON.parse(raw ?? "null")).data ?? initial;
  } catch {
    return initial;
  }
}

const changed = "cursopus-tailor-onboarding-change";
function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener("storage", notify);
  };
}

export function onboardingStore(userId?: string) {
  const key = `cursopus-tailor-onboarding:${userId}`;
  const snapshot = () => (userId ? localStorage.getItem(key) : null);
  const read = () => decode(snapshot());
  function save(state: State) {
    if (!userId) return;
    localStorage.setItem(key, JSON.stringify(state));
    window.dispatchEvent(new Event(changed));
  }
  return {
    snapshot,
    read,
    rememberResume: (builderId: string) =>
      save({ status: "active", step: 1, builderId }),
    selectResume: (builderId: string) =>
      save({ status: "active", step: 2, builderId }),
    back: () => save({ ...read(), step: 1 }),
    createdJob: (jobId: string) => save({ ...read(), jobId }),
    handOff: () => save({ ...read(), status: "handedOff" }),
    skip: () => save({ ...read(), status: "skipped" }),
    claim(jobId: string, builderId: string) {
      const current = read();
      if (
        current.status !== "handedOff" ||
        current.autostartUsed ||
        current.jobId !== jobId ||
        current.builderId !== builderId
      )
        return false;
      save({ ...current, autostartUsed: true });
      return true;
    },
    markDone: () => save({ ...read(), status: "done" }),
  };
}

export type OnboardingStore = ReturnType<typeof onboardingStore>;
export function useTailorOnboarding(userId?: string) {
  const store = useMemo(() => onboardingStore(userId), [userId]);
  const raw = useSyncExternalStore(subscribe, store.snapshot);
  return { store, state: useMemo(() => decode(raw), [raw]) };
}
