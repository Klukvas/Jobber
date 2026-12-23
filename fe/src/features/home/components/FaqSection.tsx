import { Trans, useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

import { AI_ACTION_COSTS, PUBLIC_PLANS } from "../lib/publicPlans";
import { CHROME_WEB_STORE_URL } from "@/shared/lib/externalLinks";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/shared/lib/supportContact";
import { FaqJsonLd } from "./FaqJsonLd";

type FaqKey = "what" | "free" | "aiMatch" | "import" | "privacy" | "install";

const FAQ_KEYS: readonly FaqKey[] = [
  "what",
  "free",
  "aiMatch",
  "import",
  "privacy",
  "install",
];

const LINK_CLASS =
  "font-medium text-foreground underline underline-offset-2 hover:text-primary-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const { free, pro } = PUBLIC_PLANS;

const FAQ_VALUES = {
  price: pro.priceUsd,
  freeJobs: free.jobs,
  proJobs: pro.jobs,
  freeResumes: free.resumes,
  proResumes: pro.resumes,
  freeBuilders: free.builders,
  proBuilders: pro.builders,
  freeLetters: free.letters,
  proLetters: pro.letters,
  freeCredits: free.credits,
  proCredits: pro.credits,
  jobParsing: AI_ACTION_COSTS.jobParsing,
} as const;

/** Numbered `<0>…</0>` markers carry a link; the schema keeps only the text. */
function stripMarkers(text: string): string {
  return text.replace(/<\/?0>/g, "");
}

function chromeLink() {
  return (
    <a
      href={CHROME_WEB_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={LINK_CLASS}
    />
  );
}

const ANSWER_COMPONENTS: Partial<Record<FaqKey, readonly React.ReactElement[]>> = {
  import: [chromeLink()],
  install: [chromeLink()],
  privacy: [<Link to="/privacy" className={LINK_CLASS} />],
};

export function FaqSection(): React.JSX.Element {
  const { t } = useTranslation();

  // One ordered source for both the visible list and the FAQPage schema.
  const items = FAQ_KEYS.map((key) => ({
    key,
    question: t(`home.faq.items.${key}.q`),
    answer: stripMarkers(t(`home.faq.items.${key}.a`, FAQ_VALUES)),
  }));

  return (
    <section
      id="faq"
      aria-labelledby="faq-title"
      className="py-20 [overflow-wrap:break-word] md:py-24"
    >
      <FaqJsonLd items={items} />
      <div className="mx-auto grid max-w-[1180px] gap-8 px-6 md:grid-cols-[0.8fr_1.2fr] md:gap-16">
        <div>
          <h2
            id="faq-title"
            className="mb-4 text-[clamp(28px,4vw,40px)] font-bold leading-[1.15] tracking-[-0.02em] text-foreground"
          >
            {t("home.faq.title")}
          </h2>
          <p className="text-[17px] leading-[1.6] text-muted-foreground">
            <Trans
              i18nKey="home.faq.support"
              values={{ email: SUPPORT_EMAIL }}
              components={[<a href={SUPPORT_MAILTO} className={LINK_CLASS} />]}
            />
          </p>
        </div>

        <div className="border-t border-border">
          {FAQ_KEYS.map((key, index) => (
            <details
              key={key}
              data-faq-key={key}
              className="group border-b border-border"
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 rounded-md py-5 text-[17px] font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-[19px] [&::-webkit-details-marker]:hidden">
                <span data-testid="faq-question">{items[index].question}</span>
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 -translate-y-0.5 rotate-45 border-b-2 border-r-2 border-muted-foreground transition-transform motion-reduce:transition-none group-open:translate-y-0.5 group-open:-rotate-[135deg]"
                />
              </summary>
              <p
                data-testid="faq-answer"
                className="pb-6 pr-8 text-[16px] leading-[1.65] text-muted-foreground"
              >
                <Trans
                  i18nKey={`home.faq.items.${key}.a`}
                  values={FAQ_VALUES}
                  components={ANSWER_COMPONENTS[key] ? [...ANSWER_COMPONENTS[key]] : []}
                />
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
