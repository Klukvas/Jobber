import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { cn } from "@/shared/lib/utils";
import { FEATURES } from "@/shared/lib/features";
import { Button } from "@/shared/ui/Button";
import { AI_ACTION_COSTS, PUBLIC_PLANS, type PublicPlanId } from "../lib/publicPlans";

interface PricingActions {
  readonly isAuthenticated: boolean;
  readonly onRegister: () => void;
  readonly onGoPlatform: () => void;
  readonly onChoosePlan: () => void;
}

/**
 * A page that already introduces the plans with its own heading hides the
 * section intro and names the region by that heading instead.
 */
type PricingIntro =
  | { readonly showIntro?: true; readonly labelledBy?: never }
  | { readonly showIntro: false; readonly labelledBy: string };

type PricingSectionProps = PricingActions & PricingIntro;

const rows = ["jobs", "board", "resumes", "builders", "letters", "credits", "assistant"] as const;
const plans = ["free", "pro"] as const;
const proColumn = "bg-[hsl(var(--landing-lime-tint))]";

function PlanHeader({
  plan,
  onClick,
}: {
  readonly plan: PublicPlanId;
  readonly onClick?: () => void;
}) {
  const { t } = useTranslation();
  const isPro = plan === "pro";
  return (
    <th
      scope="col"
      role="columnheader"
      className={cn(
        "align-top md:w-[29%]",
        isPro && proColumn,
        isPro && "shadow-[inset_0_3px_0_hsl(var(--primary))]",
      )}
    >
      <div className="text-lg font-bold md:text-xl">{t(`home.pricing.${plan}`)}</div>
      <div className="mt-1 text-[28px] font-bold tabular-nums tracking-tight md:text-[40px]">
        ${PUBLIC_PLANS[plan].priceUsd}{" "}
        <small className="block text-[13px] font-medium tracking-normal text-muted-foreground md:inline md:text-base">
          {t(`home.pricing.${plan}Period`)}
        </small>
      </div>
      <div className="mt-1 text-[13px] font-normal text-muted-foreground md:text-[15px]">
        {t(`home.pricing.${plan}Note`)}
      </div>
      <Button
        data-testid={`pricing-${plan}-cta`}
        variant={isPro ? "default" : "outline"}
        className="mt-4 h-auto min-h-11 w-full whitespace-normal rounded-lg px-2 text-base font-semibold md:w-auto md:px-5 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 max-sm:h-auto"
        onClick={onClick}
        disabled={!onClick}
      >
        {t(onClick ? `home.pricing.${plan}Cta` : "home.pricing.comingSoon")}
      </Button>
    </th>
  );
}

function PlanValue({
  plan,
  row,
}: {
  readonly plan: PublicPlanId;
  readonly row: (typeof rows)[number];
}) {
  const { t } = useTranslation();
  const value = PUBLIC_PLANS[plan][row];
  if (row === "credits") {
    const { free, pro } = PUBLIC_PLANS;
    return plan === "free"
      ? t("home.pricing.freeCredits", {
          freeCredits: free.credits,
          freeRuns: free.approxTailoringRuns,
        })
      : t("home.pricing.proCredits", { proCredits: pro.credits, proRuns: pro.approxTailoringRuns });
  }
  if (typeof value === "number") return value;
  return (
    <>
      <span
        aria-hidden="true"
        className={value ? "text-primary-ink" : "font-normal text-muted-foreground"}
      >
        {value ? "✓" : t("home.pricing.no")}
      </span>
      <span className="sr-only">
        {t(value ? "home.pricing.included" : "home.pricing.unavailable")}
      </span>
    </>
  );
}

// Below md each row label sits on its own line above the two plan values, so the
// plan columns get half the width and the CTAs fit at 16px. That needs grid rows,
// and Safari drops table semantics from a table whose parts are not
// display:table, hence the explicit ARIA roles on every part.
const MOBILE_STACK =
  "max-md:block max-md:[&>*]:block max-md:[&_tr]:grid max-md:[&_tr]:grid-cols-2";

function ComparisonTable({
  isAuthenticated,
  onRegister,
  onGoPlatform,
  onChoosePlan,
  className,
}: PricingActions & { readonly className?: string }) {
  const { t } = useTranslation();
  const captionId = useId();
  const proAction = isAuthenticated ? onChoosePlan : onRegister;
  return (
    <table
      data-testid="pricing-table"
      role="table"
      aria-labelledby={captionId}
      className={cn(
        "w-full table-fixed overflow-hidden rounded-[18px] bg-card text-left shadow-sm ring-1 ring-border",
        "text-sm [overflow-wrap:break-word] md:text-base [&_td]:font-semibold [&_th]:font-medium",
        "[&_tr>*]:px-1.5 [&_tr>*]:py-3 md:[&_tr>*]:px-7 md:[&_tr>*]:py-4",
        MOBILE_STACK,
        className,
      )}
    >
      <caption id={captionId} className="sr-only">
        {t("home.pricing.caption")}
      </caption>
      <thead role="rowgroup">
        <tr role="row" className="border-b">
          {/* Kept for screen readers so header columns line up with body columns. */}
          <td role="cell" className="max-md:sr-only" />
          <PlanHeader plan="free" onClick={isAuthenticated ? onGoPlatform : onRegister} />
          <PlanHeader plan="pro" onClick={FEATURES.PAYMENTS ? proAction : undefined} />
        </tr>
      </thead>
      <tbody role="rowgroup" className="divide-y [&_td]:tabular-nums">
        {rows.map((row) => {
          const label = t(`home.pricing.rows.${row}`);
          return (
            <tr key={row} role="row" data-plan-row={row}>
              <th
                scope="row"
                role="rowheader"
                className="max-md:col-span-2 max-md:!pb-0 max-md:text-[13px] max-md:text-muted-foreground"
              >
                {row === "assistant" ? (
                  <Link
                    className="inline-flex min-h-11 max-w-full items-center underline underline-offset-4"
                    to="/docs/mcp"
                  >
                    {label}
                  </Link>
                ) : (
                  label
                )}
              </th>
              {plans.map((plan) => (
                <td key={plan} role="cell" className={plan === "pro" ? proColumn : undefined}>
                  <PlanValue row={row} plan={plan} />
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function PricingSection({
  showIntro = true,
  labelledBy,
  ...actions
}: PricingSectionProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <section
      id="pricing"
      aria-labelledby={showIntro ? "pricing-title" : labelledBy}
      className={cn(
        "mx-auto max-w-[1180px] px-6",
        showIntro ? "py-16 md:py-24" : "pb-16 pt-8 md:pb-24 md:pt-10",
      )}
    >
      {showIntro && (
        <>
          <h2
            id="pricing-title"
            className="max-w-[680px] text-[clamp(28px,3vw,40px)] font-bold leading-tight tracking-tight"
          >
            {t("home.pricing.title")}
          </h2>
          <p className="mt-3 max-w-[640px] text-lg text-muted-foreground">
            {t("home.pricing.subtitle")}
          </p>
        </>
      )}
      <ComparisonTable {...actions} className={showIntro ? "mt-10 md:mt-12" : undefined} />
      <div className="mt-5 max-w-[820px] leading-relaxed text-muted-foreground">
        <p data-testid="pricing-copy-limit">{t("home.pricing.copyLimit")}</p>
        <details data-testid="pricing-credits" className="mt-3">
          <summary className="min-h-11 cursor-pointer py-2 font-semibold text-foreground">
            {t("home.pricing.creditsTitle")}
          </summary>
          <p>{t("home.pricing.creditsBody", AI_ACTION_COSTS)}</p>
        </details>
        <p data-testid="pricing-legal" className="mt-4 text-sm leading-relaxed">
          {t("home.pricing.comparison")}
        </p>
        <Link
          to="/refund"
          className="inline-flex min-h-11 items-center text-sm underline underline-offset-4"
        >
          {t("home.footer.refund")}
        </Link>
      </div>
    </section>
  );
}
