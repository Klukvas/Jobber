import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/shared/ui/Button";
import { Dialog, DialogContent, DialogTitle } from "@/shared/ui/Dialog";
import { useSidebarStore } from "@/stores/sidebarStore";
import { StepIndicator } from "@/features/onboarding/StepIndicator";
import { ResumeStep } from "./ResumeStep";
import { JobStep } from "./JobStep";
import { useTailorOnboarding } from "./useTailorOnboarding";

export function TailorOnboardingDialog({
  userId,
  unavailable,
}: {
  userId: string;
  unavailable: boolean;
}) {
  const { t } = useTranslation();
  const { state, store } = useTailorOnboarding(userId);
  const expanded = useSidebarStore((s) => s.isExpanded);
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();
  const blocked = error ?? (unavailable ? "ai.unavailable" : undefined);
  const requestClose = () => {
    if (blocked) store.skip();
    else if (!pending) setConfirm(!confirm);
  };
  return (
    <Dialog
      open
      onOpenChange={requestClose}
      className={expanded ? "md:translate-x-32" : "md:translate-x-8"}
    >
      <DialogContent className="m-0 max-h-[90dvh] space-y-4 sm:m-4">
        <DialogTitle>
          {t(
            confirm
              ? "tailorOnboarding.confirm"
              : state.step === 1
                ? "tailorOnboarding.resume"
                : "tailorOnboarding.job",
          )}
        </DialogTitle>
        {blocked ? (
          <>
            <p role="alert">{t(blocked)}</p>
            <Button onClick={store.skip}>{t("common.close")}</Button>
          </>
        ) : (
          <>
            <div hidden={confirm} className="space-y-4">
              <StepIndicator currentStep={state.step - 1} totalSteps={2} />
              {state.step === 1 ? (
                <ResumeStep
                  store={store}
                  builderId={state.builderId}
                  onPending={setPending}
                  onBlocked={setError}
                />
              ) : (
                <JobStep
                  store={store}
                  jobId={state.jobId}
                  pending={pending}
                  onPending={setPending}
                />
              )}
            </div>
            <div className="flex justify-end gap-2">
              {confirm ? (
                <Button variant="outline" onClick={() => setConfirm(false)}>
                  {t("common.cancel")}
                </Button>
              ) : (
                state.step === 2 &&
                !state.jobId && (
                  <Button
                    disabled={pending}
                    variant="outline"
                    onClick={store.back}
                  >
                    {t("common.back")}
                  </Button>
                )
              )}
              <Button disabled={pending} variant="ghost" onClick={store.skip}>
                {t("tailorOnboarding.skip")}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
