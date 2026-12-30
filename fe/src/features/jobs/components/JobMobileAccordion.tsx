import { useState, useCallback, useMemo, memo } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ChevronDown, ChevronRight } from "lucide-react";
import { JobCardBase } from "./JobCardBase";
import { useJobsListReturnState } from "@/features/jobs/lib/jobsListReturn";
import type { JobDTO } from "@/shared/types/api";

export interface MobileColumnData {
  id: string;
  label: string;
  jobs: JobDTO[];
}

interface AccordionProps {
  columns: MobileColumnData[];
  onAddComment: (job: JobDTO) => void;
  onAddStage: (job: JobDTO) => void;
  onDelete: (job: JobDTO) => void;
}

interface MobileCardProps {
  job: JobDTO;
  onAddComment: (job: JobDTO) => void;
  onAddStage: (job: JobDTO) => void;
  onDelete: (job: JobDTO) => void;
}

const MobileCard = memo(function MobileCard({
  job,
  onAddComment,
  onAddStage,
  onDelete,
}: MobileCardProps) {
  const navigate = useNavigate();
  // So the detail page's Back returns to this board, filters and all.
  const returnState = useJobsListReturnState();
  return (
    <JobCardBase
      job={job}
      onTitleClick={() =>
        navigate(`/app/jobs/${job.id}`, { state: returnState })
      }
      onAddComment={onAddComment}
      onAddStage={onAddStage}
      onDelete={onDelete}
    />
  );
});

function defaultOpenIds(columns: MobileColumnData[]): Set<string> {
  const first = columns.find((c) => c.jobs.length > 0) ?? columns[0];
  return first ? new Set([first.id]) : new Set();
}

export function JobMobileAccordion({
  columns,
  onAddComment,
  onAddStage,
  onDelete,
}: AccordionProps) {
  const { t } = useTranslation();
  // `null` means the user hasn't touched the accordion yet, so we show the
  // default open column. Any Set (including an empty one) is a user-controlled
  // state — collapsing every stage must stay collapsed instead of snapping the
  // default column back open.
  const [openIds, setOpenIds] = useState<Set<string> | null>(null);

  // Derive effective open IDs at render time — avoids setState-in-effect lint rule.
  // Before any interaction, open the default column; afterwards honor the user's
  // choice (an empty set = all stages collapsed), dropping only stale column IDs.
  const effectiveOpenIds = useMemo(() => {
    if (openIds === null) return defaultOpenIds(columns);
    const currentIds = new Set(columns.map((c) => c.id));
    return new Set([...openIds].filter((id) => currentIds.has(id)));
  }, [openIds, columns]);

  const toggle = useCallback(
    (id: string) => {
      setOpenIds((prev) => {
        const next = new Set(prev ?? defaultOpenIds(columns));
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [columns],
  );

  return (
    <div className="space-y-2">
      {columns.map((col) => {
        const isOpen = effectiveOpenIds.has(col.id);
        const headerId = `accordion-header-${col.id}`;
        const contentId = `accordion-content-${col.id}`;

        return (
          <div
            key={col.id}
            className="rounded-lg border border-l-4 border-l-primary/60 bg-accent/50 dark:bg-muted/30"
          >
            <button
              id={headerId}
              aria-expanded={isOpen}
              aria-controls={contentId}
              className="flex items-center justify-between w-full px-3 py-3 text-left"
              onClick={() => toggle(col.id)}
            >
              <div className="flex items-center gap-2">
                {isOpen ? (
                  <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                ) : (
                  <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                )}
                <span className="text-sm font-semibold">{col.label}</span>
              </div>
              <span className="inline-flex items-center justify-center rounded-full bg-foreground/10 dark:bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground min-w-[1.5rem]">
                {col.jobs.length}
              </span>
            </button>

            {isOpen && (
              <div
                id={contentId}
                role="region"
                aria-labelledby={headerId}
                className="px-2 pb-2 space-y-2"
              >
                {col.jobs.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-4">
                    {t("jobs.board.emptyColumn")}
                  </p>
                ) : (
                  col.jobs.map((job) => (
                    <MobileCard
                      key={job.id}
                      job={job}
                      onAddComment={onAddComment}
                      onAddStage={onAddStage}
                      onDelete={onDelete}
                    />
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
