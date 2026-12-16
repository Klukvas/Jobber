import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { jobsService } from "@/services/jobsService";
import { useAIAvailability } from "@/shared/hooks/useAIAvailability";
import { useAuthStore } from "@/stores/authStore";
import { TailorOnboardingDialog } from "@/features/tailor-onboarding/TailorOnboardingDialog";
import {
  isEligibleSignup,
  useTailorOnboarding,
} from "@/features/tailor-onboarding/useTailorOnboarding";
import { useOnboarding } from "./useOnboarding";
import { WelcomeWizard } from "./WelcomeWizard";

function LegacyTour() {
  const { shouldShow, complete, dismissForSession } = useOnboarding();
  return (
    <WelcomeWizard
      open={shouldShow}
      onComplete={complete}
      onDismissForSession={dismissForSession}
    />
  );
}

function SignupGate({
  userId,
  checkout,
}: {
  userId: string;
  checkout: boolean;
}) {
  const { state } = useTailorOnboarding(userId);
  const { complete } = useOnboarding();
  const [started, setStarted] = useState(false);
  const active = state.status === "active" && !checkout;
  const jobs = useQuery({
    queryKey: ["jobs", "onboarding", userId],
    queryFn: ({ signal }) =>
      jobsService.list({ limit: 1, status: "all" }, { signal }),
    enabled: active && !state.jobId,
  });
  const ai = useAIAvailability(active);
  const available = ai.available;
  // A saved job is the short recovery window between create and navigation.
  const canContinue = !!state.jobId || jobs.data?.pagination.total === 0;
  const eligible = active && available && canContinue;
  if (eligible && !started) setStarted(true);
  useEffect(() => {
    if (started) complete();
  }, [started, complete]);
  if (checkout) return null;
  if (state.status !== "active") return <LegacyTour />;
  if (started && canContinue)
    return (
      <TailorOnboardingDialog userId={userId} unavailable={ai.unavailable} />
    );
  if (eligible || jobs.isLoading || ai.isChecking) return null;
  return <LegacyTour />;
}

export function OnboardingGate({ checkout }: { checkout: boolean }) {
  const user = useAuthStore((s) => s.user);
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  return authenticated && user && isEligibleSignup(user) ? (
    <SignupGate key={user.id} userId={user.id} checkout={checkout} />
  ) : (
    <LegacyTour />
  );
}
