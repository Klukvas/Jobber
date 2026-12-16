import { useState } from "react";
import { Button } from "@/shared/ui/Button";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { adminService, type Cohort } from "@/services/adminService";
import { useAdminScope } from "@/shared/hooks/useAdminAccess";
import { adminKeys } from "@/shared/lib/adminCapability";

const columns = ["signups", "verified", "activated", "activated_24h", "paywall", "checkout", "paid"] as const;
const previous = { activated: "signups", activated_24h: "signups", paywall: "activated", checkout: "paywall", paid: "checkout" } as const;

function CohortTable({ rows, weekly }: { rows: Cohort[]; weekly?: boolean }) {
  const { t, i18n } = useTranslation();
  const percent = new Intl.NumberFormat(i18n.language, { style: "percent", maximumFractionDigits: 1 });
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm tabular-nums">
        <caption className="p-2 text-left font-semibold">{t(weekly ? "cohorts.weekly" : "cohorts.totals")}</caption>
        <thead><tr>{[...(weekly ? ["week"] : []), "source", ...columns].map(column =>
          <th key={column} scope="col" className="p-2">{t(`cohorts.${column}`)}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td className="p-2" colSpan={columns.length + (weekly ? 2 : 1)}>
            {t(weekly ? "cohorts.emptyRange" : "cohorts.empty")}
          </td></tr>}
          {rows.map(row => (
          <tr key={JSON.stringify([row.week, row.source])} className="border-t">
            {weekly && <td className="whitespace-nowrap p-2">{row.week}</td>}
            <th scope="row" className="p-2">{row.source}</th>
            {columns.map(column => {
              const base = column === "signups" || column === "verified" ? undefined : row[previous[column]];
              return <td key={column} className="whitespace-nowrap p-2">{row[column]}
                {base !== undefined && ` (${base ? percent.format(row[column] / base) : "—"})`}</td>;
            })}
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function AdminCohortsPanel() {
  const { t } = useTranslation();
  const scope = useAdminScope();
  const [weeks, setWeeks] = useState(8);
  const [expanded, setExpanded] = useState(false);
  const [include, setInclude] = useState(false);
  const query = useQuery({
    queryKey: [...adminKeys.stats(scope), "cohorts", weeks, include],
    queryFn: ({ signal }) => adminService.cohorts(weeks, include, signal),
    enabled: !!scope.actor && !scope.denied && !scope.statsUpdates,
    retry: false,
    placeholderData: keepPreviousData,
  });
  return <section className="space-y-3 rounded-xl border p-4" aria-label={t("cohorts.title")}>
    <h2 className="text-lg font-semibold">{t("cohorts.title")}</h2>
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={include}
      onChange={event => setInclude(event.target.checked)} />{t("cohorts.includeTest")}</label>
    {query.isError ? <div className="space-y-2">
      <p role="alert">{t("cohorts.loadError")}</p>
      <Button variant="outline" disabled={query.isFetching || !!scope.statsUpdates} onClick={() => void query.refetch()}>{t("admin.retry")}</Button>
    </div>
      : query.isPending && !query.data ? <p role="status">{t("cohorts.loading")}</p>
      : <>
        <CohortTable rows={query.data.totals} />
        <p className="text-sm text-muted-foreground">{t("cohorts.countingNote")}</p>
        <details open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}><summary className="cursor-pointer">{t("cohorts.weekly")}</summary>
          <label className="flex items-center gap-2 p-2">{t("cohorts.weeks")}
            <select value={weeks} onChange={event => setWeeks(Number(event.target.value))}>
              {[8, 12, 26].map(value => <option key={value}>{value}</option>)}
            </select></label>
          <CohortTable rows={query.data.weekly} weekly />
        </details>
      </>}
  </section>;
}
