import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/shared/ui/Button";
import { HeroPicture } from "./HeroPicture";

export interface HeroSectionProps {
  readonly isAuthenticated: boolean;
  readonly onRegister: () => void;
  readonly onGoPlatform: () => void;
  readonly freeCredits: number;
  readonly freeRuns: number;
  readonly priceUsd: number;
}

/** The landing page's primary button: 50px tall, lime, sentence-case label. */
export const LANDING_CTA_CLASS =
  "min-h-[50px] rounded-xl px-[26px] text-[17px] font-semibold " +
  "bg-primary text-primary-foreground hover:bg-[hsl(var(--landing-lime-hover))] " +
  "max-[560px]:w-full";

export function HeroSection({
  isAuthenticated,
  onRegister,
  onGoPlatform,
  freeCredits,
  freeRuns,
  priceUsd,
}: HeroSectionProps) {
  const { t } = useTranslation();

  return (
    <section
      data-testid="landing-hero"
      className="px-0 pb-10 pt-9 max-[560px]:pb-12 max-[560px]:pt-4"
    >
      <div className="mx-auto grid w-full max-w-[1180px] items-center gap-x-14 gap-y-12 px-6 min-[961px]:grid-cols-[1.1fr_1fr] max-[560px]:gap-y-4">
        <div className="min-w-0">
          <h1 className="text-[clamp(32px,4vw,52px)] font-bold leading-[1.08] tracking-[-0.022em] max-[560px]:text-[28px]">
            {t("home.hero.title")}
          </h1>
          <p className="mt-[22px] max-w-[540px] text-[clamp(17px,1.5vw,20px)] leading-[1.55] text-[hsl(var(--landing-ink-secondary))] max-[560px]:mt-2 max-[560px]:text-base max-[560px]:leading-snug">
            {t("home.hero.subtitle")}
          </p>
          <div className="mt-[34px] flex flex-wrap items-center gap-[18px] max-[560px]:mt-4 max-[560px]:gap-2">
            {isAuthenticated ? (
              <Button
                data-testid="hero-cta"
                className={LANDING_CTA_CLASS}
                onClick={onGoPlatform}
              >
                {t("home.hero.ctaGoPlatform")}
              </Button>
            ) : (
              <>
                <Button
                  data-testid="hero-cta"
                  className={LANDING_CTA_CLASS}
                  onClick={onRegister}
                >
                  {t("home.hero.cta")}
                </Button>
                <div
                  data-testid="hero-price-line"
                  className="max-w-[340px] text-base leading-[1.45] text-[hsl(var(--landing-ink-secondary))] max-[560px]:max-w-none max-[560px]:text-sm max-[560px]:leading-snug"
                >
                  <p>
                    <Trans
                      i18nKey="home.hero.priceLine"
                      values={{
                        freeCredits,
                        freeRuns,
                        proLink: t("home.hero.proLink", { price: priceUsd }),
                      }}
                      components={[
                        <Link
                          key="pricing"
                          to="/#pricing"
                          className="whitespace-nowrap font-semibold text-foreground underline underline-offset-[3px]"
                        />,
                      ]}
                    />
                  </p>
                  <p className="mt-1.5">{t("home.pricing.copyLimit")}</p>
                </div>
              </>
            )}
          </div>
        </div>
        <HeroPicture />
      </div>
    </section>
  );
}
