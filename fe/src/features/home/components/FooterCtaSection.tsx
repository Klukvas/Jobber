import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/shared/ui/Button";
import { LANDING_CTA_CLASS } from "./HeroSection";

export interface FooterCtaSectionProps {
  readonly isAuthenticated: boolean;
  readonly onRegister: () => void;
  readonly onGoPlatform: () => void;
  readonly priceUsd: number;
}

export function FooterCtaSection({
  isAuthenticated,
  onRegister,
  onGoPlatform,
  priceUsd,
}: FooterCtaSectionProps) {
  const { t } = useTranslation();

  return (
    <section
      data-testid="landing-final-cta"
      className="border-t border-[hsl(var(--landing-line-soft))] py-[104px] text-center max-[560px]:py-[52px]"
    >
      <div className="mx-auto max-w-[1180px] px-6">
        <h2 className="mx-auto max-w-[20ch] text-[clamp(28px,3.2vw,40px)] font-bold leading-[1.15] tracking-[-0.02em]">
          {t("home.cta.title")}
        </h2>
        <p className="mx-auto mt-4 max-w-[540px] text-[clamp(18px,1.5vw,20px)] leading-[1.55] text-[hsl(var(--landing-ink-secondary))]">
          {t("home.cta.subtitle")}
        </p>
        <div className="mt-[34px] flex flex-wrap items-center justify-center gap-[18px] max-[560px]:mt-5 max-[560px]:gap-3.5">
          <Button
            className={LANDING_CTA_CLASS}
            onClick={isAuthenticated ? onGoPlatform : onRegister}
          >
            {isAuthenticated
              ? t("home.hero.ctaGoPlatform")
              : t("home.cta.button")}
          </Button>
          {!isAuthenticated && (
            <p className="text-left text-base leading-[1.45] text-[hsl(var(--landing-ink-secondary))] max-[560px]:text-[15px]">
              <Trans
                i18nKey="home.cta.priceLine"
                values={{
                  proLink: t("home.hero.proLink", { price: priceUsd }),
                }}
                components={[
                  <Link
                    key="pricing"
                    to="/#pricing"
                    className="font-semibold text-foreground underline underline-offset-[3px]"
                  />,
                ]}
              />
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
