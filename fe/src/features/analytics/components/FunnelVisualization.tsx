import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { FunnelAnalytics } from "@/services/analyticsService";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/shared/ui/Card";
import { Skeleton } from "@/shared/ui/Skeleton";
import { EmptyState } from "@/shared/ui/EmptyState";
import { TrendingUp, ArrowRight, XCircle } from "lucide-react";

// Top-level funnel buckets are backend-derived phase names; map their key to a
// localized label. Unknown names (drill-down sub-stages, or older shared
// snapshots that stored template names) fall back to the raw name.
const PHASE_LABEL_KEY: Record<string, string> = {
  applied: "analytics.funnel.phaseApplied",
  in_progress: "analytics.funnel.phaseInProgress",
  offer: "analytics.funnel.phaseOffer",
};

export function FunnelVisualization({
  data,
  isLoading,
}: {
  data?: FunnelAnalytics;
  isLoading: boolean;
}) {
  const { t } = useTranslation();

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            {t("analytics.funnel.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4">
                <Skeleton className="h-12 flex-1" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data?.stages || data.stages.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="h-5 w-5" />
            {t("analytics.funnel.title")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <EmptyState
            icon={<TrendingUp className="h-12 w-12" />}
            title={t("analytics.funnel.noData")}
            description={t("analytics.funnel.noDataDescription")}
          />
        </CardContent>
      </Card>
    );
  }

  const maxCount = Math.max(...data.stages.map((s) => s.count), data.rejected?.total ?? 0, 1);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5" />
          {t("analytics.funnel.title")}
        </CardTitle>
        <CardDescription>{t("analytics.funnel.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {data.stages.map((stage, index) => {
            const widthPercent = (stage.count / maxCount) * 100;
            return (
              <div key={stage.stage_name} className="space-y-1">
                <div className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-medium">
                    {PHASE_LABEL_KEY[stage.stage_name]
                      ? t(PHASE_LABEL_KEY[stage.stage_name])
                      : stage.stage_name}
                  </span>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-muted-foreground">
                    {/* One counted message, not a number glued to a noun:
                        "1 applications" was the English reading of that, and
                        Russian and Ukrainian need three forms, not two. */}
                    <span>
                      {t("analytics.applicationsCount", {
                        count: stage.count,
                      })}
                    </span>
                    {index > 0 && (
                      <>
                        <span className="text-green-700 dark:text-green-400">
                          {stage.conversion_rate}%{" "}
                          {t("analytics.funnel.converted")}
                        </span>
                        <span className="text-red-600 dark:text-red-400">
                          {stage.drop_off_rate}% {t("analytics.funnel.dropOff")}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <div className="h-8 bg-accent dark:bg-muted rounded-md overflow-hidden">
                  <div
                    className="h-full bg-primary/80 rounded-md transition-all duration-500 motion-safe:animate-grow-bar flex items-center justify-end"
                    style={
                      {
                        width: `${widthPercent}%`,
                        "--bar-w": `${widthPercent}%`,
                      } as CSSProperties
                    }
                  >
                    {widthPercent > 15 && (
                      <span className="mr-2 text-xs text-primary-foreground font-medium">
                        {stage.count}
                      </span>
                    )}
                  </div>
                </div>
                {stage.sub_stages && stage.sub_stages.length > 0 && (
                  <div className="mt-1.5 space-y-1 border-l-2 border-muted pl-3">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t("analytics.funnel.stageBreakdown")}
                    </p>
                    {stage.sub_stages.map((sub) => (
                      <div
                        key={sub.stage_name}
                        className="flex items-center justify-between text-xs text-muted-foreground"
                      >
                        <span>{sub.stage_name}</span>
                        <span>{sub.count}</span>
                      </div>
                    ))}
                  </div>
                )}
                {index < data.stages.length - 1 && (
                  <div className="flex justify-center py-1">
                    <ArrowRight className="h-4 w-4 text-muted-foreground rotate-90" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Terminal rejections: a status outcome, not a pipeline stage */}
        {data.rejected && data.rejected.total > 0 && (
          <div className="mt-5 border-t pt-4 space-y-1">
            <div className="flex flex-col gap-0.5 text-sm sm:flex-row sm:items-center sm:justify-between">
              <span className="flex items-center gap-1.5 font-medium text-red-600 dark:text-red-400">
                <XCircle className="h-4 w-4" />
                {t("analytics.funnel.rejected")}
              </span>
              <span className="text-muted-foreground">
                {t("analytics.applicationsCount", {
                  count: data.rejected.total,
                })}
              </span>
            </div>
            <div className="h-8 bg-accent dark:bg-muted rounded-md overflow-hidden">
              <div
                className="h-full bg-red-500/70 rounded-md transition-all duration-500 motion-safe:animate-grow-bar flex items-center justify-end"
                style={
                  {
                    width: `${(data.rejected.total / maxCount) * 100}%`,
                    "--bar-w": `${(data.rejected.total / maxCount) * 100}%`,
                  } as CSSProperties
                }
              >
                {(data.rejected.total / maxCount) * 100 > 15 && (
                  <span className="mr-2 text-xs text-white font-medium">
                    {data.rejected.total}
                  </span>
                )}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              {t("analytics.funnel.rejectedByStage")}:{" "}
              {data.rejected.by_stage
                .map((s) => `${s.stage_name} — ${s.count}`)
                .join(" · ")}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
