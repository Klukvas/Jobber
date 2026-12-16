import { isAIActionCancelled } from "@/shared/lib/aiCredits";
import { useAIAvailability, aiErrorKey } from "@/shared/hooks/useAIAvailability";
import { AIAvailabilityNotice } from "@/shared/ui/AIAvailabilityNotice";
import { useState } from "react";
import { flushResumeDocument } from "../lib/resumeDocumentSync";
import { useTranslation } from "react-i18next";
import {
  ShieldCheck,
  Loader2,
  AlertCircle,
  AlertTriangle,
  Info,
} from "lucide-react";
import { useResumeBuilderStore } from "@/stores/resumeBuilderStore";
import { useATSCheck } from "../hooks/useATSCheck";
import type { ATSCheckResult, ATSIssue } from "../hooks/useATSCheck";
import { Button } from "@/shared/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/Card";
import { cn } from "@/shared/lib/utils";
import { ApiError } from "@/services/api";
import { FEATURES } from "@/shared/lib/features";
import { UpgradeModal } from "@/features/subscription/components/UpgradeModal";
import { useMonthlyResetDate } from "@/features/subscription/useMonthlyResetDate";
import { useSubscription } from "@/shared/hooks/useSubscription";

const SEVERITY_STYLES: Record<ATSIssue["severity"], string> = {
  critical: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  warning:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
  info: "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
};

const SEVERITY_ICONS: Record<ATSIssue["severity"], React.ElementType> = {
  critical: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

function getScoreColor(score: number): string {
  if (score >= 80) return "text-green-600 dark:text-green-400";
  if (score >= 60) return "text-yellow-600 dark:text-yellow-400";
  return "text-red-600 dark:text-red-400";
}

function getScoreBorderColor(score: number): string {
  if (score >= 80) return "border-green-500";
  if (score >= 60) return "border-yellow-500";
  return "border-red-500";
}

export function ATSCheckerPanel() {
  const { t } = useTranslation();
  const { unavailable, isChecking, markUnavailable } = useAIAvailability();
  const resume = useResumeBuilderStore((s) => s.resume);
  const atsCheck = useATSCheck();
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  // A failed re-check used to wipe the score that was already on screen, so a
  // customer who hit the monthly limit lost the report they had just read.
  const [lastResult, setLastResult] = useState<{
    revision: string;
    data: ATSCheckResult;
  } | null>(null);
  const resetDate = useMonthlyResetDate();
  // The ATS check spends the same monthly AI allowance as match scoring and
  // resume assistance, so the message has to name the allowance — and its size
  // — rather than a single feature the customer may not even have used.
  const { limits, isFree, nextPlan } = useSubscription();

  const [isSyncing, setIsSyncing] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const handleCheck = async () => {
    if (!resume || unavailable || isChecking || isSyncing || atsCheck.isPending) return;
    setIsSyncing(true);
    setSaveError(false);
    try {
      await flushResumeDocument(resume.id);
      const live = useResumeBuilderStore.getState().resume;
      if (!live || live.id !== resume.id) return;
      const revision = JSON.stringify(live);
      atsCheck.mutate(live.id, {
        onError: markUnavailable,
        onSuccess: (data) => {
          if (
            JSON.stringify(useResumeBuilderStore.getState().resume) === revision
          ) {
            setLastResult({ revision, data });
          }
        },
      });
    } catch {
      if (useResumeBuilderStore.getState().resume?.id === resume.id)
        setSaveError(true);
    } finally {
      setIsSyncing(false);
    }
  };

  const result =
    lastResult?.revision === JSON.stringify(resume) ? lastResult.data : null;

  const isQuotaError =
    atsCheck.error instanceof ApiError &&
    atsCheck.error.code === "PLAN_LIMIT_REACHED";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-primary-ink" />
        <h2 className="text-lg font-semibold">
          {t("resumeBuilder.ats.title")}
        </h2>
      </div>

      <AIAvailabilityNotice unavailable={unavailable} />
      <Button
        onClick={handleCheck}
        disabled={unavailable || isChecking || isSyncing || atsCheck.isPending || !resume}
        variant="outline"
        className="w-full"
      >
        {atsCheck.isPending ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            {t("resumeBuilder.ats.checking")}
          </>
        ) : (
          <>
            <ShieldCheck className="h-4 w-4" aria-hidden />
            {t("resumeBuilder.ats.check")}
          </>
        )}
      </Button>

      {saveError && (
        <p role="alert" className="text-sm text-destructive">
          {t("resumeBuilder.analysis.saveError")}
        </p>
      )}

      {atsCheck.isError && !isAIActionCancelled(atsCheck.error) &&
        (isQuotaError ? (
          // A quota is not a failure — it needs the reason, the reset date and
          // a way forward, not a red "an error occurred".
          <div
            role="status"
            className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950"
          >
            <p className="text-amber-800 dark:text-amber-200">
              {t("settings.subscription.limitReachedAIMonthly", {
                count: limits.max_ai_requests,
              })}
            </p>
            {!isFree && (
              <p className="text-amber-700 dark:text-amber-300">
                {t("settings.subscription.resetsOn", { date: resetDate })}
              </p>
            )}
            {FEATURES.PAYMENTS && nextPlan && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setUpgradeOpen(true)}
              >
                {t("paywall.cta.seePro")}
              </Button>
            )}
          </div>
        ) : (
          <p role="alert" className="text-sm text-destructive">
            {t(aiErrorKey(atsCheck.error))}
          </p>
        ))}

      {result && (
        <div className="space-y-4">
          {/* Score Display */}
          <div className="flex justify-center">
            <div
              className={cn(
                "flex h-28 w-28 flex-col items-center justify-center rounded-full border-4",
                getScoreBorderColor(result.score),
              )}
            >
              <span
                className={cn(
                  "text-3xl font-bold",
                  getScoreColor(result.score),
                )}
              >
                {result.score}
              </span>
              <span className="text-xs text-muted-foreground">
                {t("resumeBuilder.ats.score")}
              </span>
            </div>
          </div>

          {/* Issues */}
          <Card>
            <CardHeader className="p-4 pb-2">
              <CardTitle className="text-sm font-medium">
                {t("resumeBuilder.ats.issues")}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 pt-0">
              {result.issues.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("resumeBuilder.ats.noIssues")}
                </p>
              ) : (
                <ul className="space-y-2">
                  {result.issues.map((issue, index) => {
                    const SeverityIcon = SEVERITY_ICONS[issue.severity];
                    return (
                      <li key={index} className="flex items-start gap-2">
                        <span
                          className={cn(
                            "mt-0.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
                            SEVERITY_STYLES[issue.severity],
                          )}
                        >
                          <SeverityIcon className="h-3 w-3" />
                          {t(`resumeBuilder.ats.${issue.severity}`)}
                        </span>
                        <span className="text-sm">{issue.description}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>

          {/* Suggestions */}
          {result.suggestions.length > 0 && (
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-medium">
                  {t("resumeBuilder.ats.suggestions")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <ul className="space-y-1.5">
                  {result.suggestions.map((suggestion, index) => (
                    <li
                      key={index}
                      className="flex items-start gap-2 text-sm text-muted-foreground"
                    >
                      <span className="mt-1 block h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                      {suggestion}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* Keywords Found */}
          {result.keywords_found.length > 0 && (
            <Card>
              <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-medium">
                  {t("resumeBuilder.ats.keywords")}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 pt-0">
                <div className="flex flex-wrap gap-1.5">
                  {result.keywords_found.map((keyword) => (
                    <span
                      key={keyword}
                      className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary-ink"
                    >
                      {keyword}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {upgradeOpen && <UpgradeModal open onOpenChange={setUpgradeOpen} />}
    </div>
  );
}
