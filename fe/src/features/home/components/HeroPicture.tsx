import { useTranslation } from "react-i18next";

const SIDE_LABEL = "mb-0.5 block text-xs font-semibold";

interface EditSidesProps {
  readonly before: string;
  readonly after: string;
}

function EditSides({ before, after }: EditSidesProps) {
  const { t } = useTranslation();
  return (
    <div className="grid gap-2.5 max-[520px]:gap-1.5 min-[521px]:grid-cols-2">
      <div className="rounded-[10px] bg-muted px-[11px] py-[9px] text-[hsl(var(--landing-ink-secondary))] max-[520px]:py-1.5">
        <small className={`${SIDE_LABEL} text-muted-foreground`}>
          {t("home.hero.picture.now")}
        </small>
        {before}
      </div>
      <div className="rounded-[10px] bg-[hsl(var(--landing-lime-tint))] px-[11px] py-[9px] text-foreground max-[520px]:py-1.5">
        <small className={`${SIDE_LABEL} text-primary-ink`}>
          {t("home.hero.picture.suggested")}
        </small>
        {after}
      </div>
    </div>
  );
}

function FakeButton({
  children,
  primary,
}: {
  readonly children: string;
  readonly primary?: boolean;
}) {
  return (
    <span
      className={
        "inline-block whitespace-nowrap rounded-[7px] px-3 py-1.5 text-[12.5px] font-semibold " +
        (primary
          ? "bg-primary text-primary-foreground"
          : "bg-card text-[hsl(var(--landing-ink-secondary))] shadow-[inset_0_0_0_1px_hsl(var(--border))]")
      }
    >
      {children}
    </span>
  );
}

/**
 * Drawn illustration of the edit-by-edit tailoring review. A picture, not a
 * working screen: the details come from a fictional resume and job, and the
 * whole thing is hidden from assistive tech behind one description.
 */
export function HeroPicture() {
  const { t } = useTranslation();

  return (
    <figure
      data-testid="hero-picture"
      aria-label={t("home.hero.picture.label")}
      className="m-0 min-w-0 overflow-hidden rounded-[14px] border bg-card text-sm leading-[1.45] max-[520px]:text-[13px] max-[520px]:leading-[1.35] shadow-[0_1px_2px_hsl(220_30%_20%/.06),0_14px_40px_-14px_hsl(220_30%_20%/.2)]"
    >
      <div
        aria-hidden="true"
        className="flex items-center gap-3 border-b border-[hsl(var(--landing-line-soft))] px-[18px] py-3.5 max-[520px]:px-3 max-[520px]:py-2"
      >
        <div className="min-w-0">
          <div className="text-[15px] font-semibold">
            {t("home.hero.picture.title")}
          </div>
          <div className="text-[13px] text-muted-foreground">
            {t("home.hero.picture.company")}
          </div>
        </div>
        <span className="ml-auto whitespace-nowrap rounded-md bg-muted px-[9px] py-[3px] text-xs font-semibold text-[hsl(var(--landing-ink-secondary))] max-[520px]:hidden">
          {t("home.hero.picture.reviewed")}
        </span>
      </div>
      <div aria-hidden="true">
        <div className="border-b border-[hsl(var(--landing-line-soft))] px-[18px] py-3.5 max-[520px]:hidden">
          <div className="mb-[9px] flex items-center gap-2.5">
            <span className="font-semibold">
              {t("home.hero.picture.summary")}
            </span>
            <span className="ml-auto whitespace-nowrap rounded-md bg-[hsl(var(--landing-lime-tint))] px-[9px] py-[3px] text-xs font-semibold text-primary-ink">
              {t("home.hero.picture.kept")}
            </span>
          </div>
          <EditSides
            before={t("home.hero.picture.summaryBefore")}
            after={t("home.hero.picture.summaryAfter")}
          />
        </div>
        <div className="px-[18px] py-3.5 max-[520px]:px-3 max-[520px]:py-2">
          <div className="mb-[9px] flex items-center gap-2.5">
            <span className="font-semibold">
              {t("home.hero.picture.experience")}
            </span>
          </div>
          <EditSides
            before={t("home.hero.picture.experienceBefore")}
            after={t("home.hero.picture.experienceAfter")}
          />
          <div className="mt-2.5 flex justify-end gap-2 max-[520px]:mt-2">
            <FakeButton>{t("home.hero.picture.skip")}</FakeButton>
            <FakeButton primary>{t("home.hero.picture.keep")}</FakeButton>
          </div>
        </div>
      </div>
      <p
        aria-hidden="true"
        className="m-0 border-t border-[hsl(var(--landing-line-soft))] bg-muted px-[18px] py-[11px] text-[13px] text-muted-foreground max-[520px]:hidden"
      >
        {t("home.hero.picture.originalNote")}
      </p>
    </figure>
  );
}
