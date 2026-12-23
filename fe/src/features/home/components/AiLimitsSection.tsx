import { useTranslation } from "react-i18next";

const LIMITS = ["find", "apply", "edit"] as const;

export function AiLimitsSection() {
  const { t } = useTranslation();

  return (
    <section
      data-testid="ai-limits"
      aria-labelledby="limits-title"
      className="bg-muted py-[72px] max-[560px]:py-12"
    >
      <div className="mx-auto grid max-w-[1180px] items-start gap-12 px-6 min-[901px]:grid-cols-[1fr_2.4fr] max-[900px]:gap-6">
        <h2
          id="limits-title"
          className="text-[clamp(24px,2.4vw,30px)] font-bold leading-[1.15] tracking-[-0.02em]"
        >
          {t("home.limits.title")}
        </h2>
        <ul className="m-0 grid list-none gap-9 p-0 text-lg min-[901px]:grid-cols-3 max-[900px]:gap-5">
          {LIMITS.map((key) => (
            <li key={key}>
              <b className="block font-semibold">
                {t(`home.limits.${key}.title`)}
              </b>
              <span className="mt-1.5 block text-[16.5px] text-[hsl(var(--landing-ink-secondary))]">
                {t(`home.limits.${key}.description`)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
