import { CHROME_WEB_STORE_URL } from "@/shared/lib/externalLinks";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/shared/lib/supportContact";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { resetConsent } from "@/shared/lib/consent";
import { LogoMark } from "@/shared/ui/Logo";
import { PoweredByFluxLab } from "@/shared/ui/PoweredByFluxLab";
import { cn } from "@/shared/lib/utils";

const [SUPPORT_EMAIL_LOCAL, SUPPORT_EMAIL_DOMAIN] = SUPPORT_EMAIL.split("@");

// 44px until `lg`: a touch device at 640-767px still taps these with a finger.
const LANDING_FOOTER_LINK = cn(
  "inline-flex min-h-11 min-w-11 items-center lg:min-h-0 lg:min-w-0",
  // Touch screens of any width keep the full target.
  "[@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11",
  "max-w-full justify-start rounded-sm text-[15px] [overflow-wrap:break-word] max-sm:[hyphens:auto] sm:text-base text-[hsl(var(--landing-ink-secondary))] hover:text-foreground hover:underline",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-muted",
);

interface FooterGroupProps {
  readonly title: string;
  readonly children: React.ReactNode;
}

function FooterGroup({ title, children }: FooterGroupProps) {
  return (
    <div>
      <h2 className="mb-3.5 text-[15.5px] font-semibold">{title}</h2>
      <ul className="m-0 grid list-none gap-1 p-0 md:gap-2.5">{children}</ul>
    </div>
  );
}

export function FooterSection() {
  const { t } = useTranslation();

  return (
    <footer
      data-testid="landing-footer"
      className="bg-muted pb-8 pt-12 text-[15.5px] sm:pb-10 sm:pt-16"
    >
      <div className="mx-auto max-w-[1180px] px-6">
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-6 gap-y-10 min-[821px]:grid-cols-[1.4fr_repeat(4,minmax(0,1fr))] min-[821px]:gap-x-10">
          <div className="col-span-full min-[821px]:col-span-1">
            <Link
              to="/#top"
              className="inline-flex min-h-11 items-center gap-2.5 rounded-md text-[19px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogoMark className="h-[30px] w-[30px]" />
              Cursopus
            </Link>
            <p className="mt-3.5 max-w-[34ch] text-[hsl(var(--landing-ink-secondary))]">
              {t("home.footer.about")}
            </p>
          </div>

          <nav aria-label={t("home.footer.product")}>
            <FooterGroup title={t("home.footer.product")}>
              <li>
                <Link
                  to="/features/applications"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.landingApplications")}
                </Link>
              </li>
              <li>
                <Link
                  to="/features/resume-builder"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.landingResumeBuilder")}
                </Link>
              </li>
              <li>
                <Link
                  to="/features/resume-tailoring"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.landingResumeTailoring")}
                </Link>
              </li>
              <li>
                <Link
                  to="/features/cover-letters"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.landingCoverLetters")}
                </Link>
              </li>
              <li>
                <Link to="/#pricing" className={LANDING_FOOTER_LINK}>
                  {t("home.footer.pricing")}
                </Link>
              </li>
            </FooterGroup>
          </nav>

          <nav aria-label={t("home.footer.resources")}>
            <FooterGroup title={t("home.footer.resources")}>
              <li>
                <Link to="/blog" className={LANDING_FOOTER_LINK}>
                  {t("blog.title")}
                </Link>
              </li>
              <li>
                <Link to="/#faq" className={LANDING_FOOTER_LINK}>
                  {t("home.nav.faq")}
                </Link>
              </li>
              <li>
                <Link to="/pricing" className={LANDING_FOOTER_LINK}>
                  {t("home.footer.pricing")}
                </Link>
              </li>
              <li>
                <a
                  href={CHROME_WEB_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.chromeExtension")}
                </a>
              </li>
              <li>
                <Link to="/docs/mcp" className={LANDING_FOOTER_LINK}>
                  {t("home.footer.assistant")}
                </Link>
              </li>
              <li>
                <Link
                  to="/guides/tailor-resume-with-claude"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.guideClaude")}
                </Link>
              </li>
              <li>
                <a href={SUPPORT_MAILTO} className={cn(LANDING_FOOTER_LINK, "[overflow-wrap:anywhere] max-sm:[hyphens:manual]")}>
                  {SUPPORT_EMAIL_LOCAL}
                  @<wbr />
                  {SUPPORT_EMAIL_DOMAIN}
                </a>
              </li>
            </FooterGroup>
          </nav>

          <nav aria-label={t("home.footer.compareTitle")}>
            <FooterGroup title={t("home.footer.compareTitle")}>
              <li>
                <Link
                  to="/compare/huntr-alternative"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.compareHuntr")}
                </Link>
              </li>
              <li>
                <Link
                  to="/compare/teal-alternative"
                  className={LANDING_FOOTER_LINK}
                >
                  {t("home.footer.compareTeal")}
                </Link>
              </li>
              <li>
                <Link to="/compare" className={LANDING_FOOTER_LINK}>
                  {t("home.footer.compareAll")}
                </Link>
              </li>
            </FooterGroup>
          </nav>

          <nav aria-label={t("home.footer.legal")}>
            <FooterGroup title={t("home.footer.legal")}>
              <li>
                <Link to="/privacy" className={LANDING_FOOTER_LINK}>
                  {t("home.footer.privacy")}
                </Link>
              </li>
              <li>
                <Link to="/terms" className={LANDING_FOOTER_LINK}>
                  {t("home.footer.terms")}
                </Link>
              </li>
              <li>
                <Link to="/refund" className={LANDING_FOOTER_LINK}>
                  {t("home.footer.refund")}
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={resetConsent}
                  className={LANDING_FOOTER_LINK}
                >
                  {t("cookieConsent.settings")}
                </button>
              </li>
            </FooterGroup>
          </nav>
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-border pt-6 text-sm text-muted-foreground">
          <span>
            {t("home.footer.landingCopyright", {
              year: new Date().getFullYear(),
            })}
          </span>
          <PoweredByFluxLab className="text-sm text-muted-foreground hover:text-foreground motion-reduce:transition-none dark:rounded-md dark:border dark:bg-card dark:px-2 [@media(pointer:coarse)]:min-h-11" />
        </div>
      </div>
    </footer>
  );
}
