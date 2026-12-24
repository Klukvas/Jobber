import type { SourcedFact } from "@/shared/content/sourcedFact";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/shared/lib/supportContact";
import {
  PUBLIC_H2,
  PUBLIC_INLINE_LINK,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { CHECKED_ON } from "../competitors";
import { sourceIndex } from "../sources";

const sourceTitles: Record<string, string> = {
  "https://cursopus.com/pricing": "Cursopus pricing",
  "https://cursopus.com/docs/mcp": "Cursopus MCP connector",
  "https://cursopus.com/features/applications": "Cursopus application tracker",
  "https://cursopus.com/features/resume-builder": "Cursopus resume builder",
  "https://cursopus.com/features/resume-tailoring": "Cursopus resume tailoring",
  "https://huntr.co/pricing": "Huntr pricing",
  "https://huntr.co/product/job-tracker": "Huntr job tracker",
  "https://huntr.co/product/resume-tailor": "Huntr resume tailoring",
  "https://huntr.co/product-updates": "Huntr product updates",
  "https://docs.huntr.co": "Huntr API for organizations",
  "https://help.huntr.co/en/articles/13413245-the-job-board":
    "Huntr job board guide",
  "https://tealhq.com/pricing": "Teal pricing",
  "https://tealhq.com/tools/job-tracker": "Teal job tracker",
  "https://tealhq.com/tools/resume-builder": "Teal resume builder",
  "https://tealhq.com/tool/job-search-chrome-extension":
    "Teal Chrome extension",
  "https://help.tealhq.com/en/articles/14435726": "Teal keyword matching",
  "https://help.tealhq.com/en/articles/9592114": "Teal AI resume tools",
  "https://help.simplify.jobs/articles/8107058-use-simplify-in-claude-chatgpt-codex-grok-and-gemini-mcp":
    "Simplify connector documentation",
};

export function CitedFact({
  fact,
  sources,
}: {
  fact: SourcedFact;
  sources: SourcedFact[];
}) {
  const number = sourceIndex(sources, fact) + 1;
  return (
    <>
      {fact.text}
      <a
        className={cn(
          PUBLIC_INLINE_LINK,
          "inline-flex min-h-11 min-w-11 items-center justify-center",
        )}
        href={`#source-${number}`}
        aria-label={`Source ${number}`}
      >
        [{number}]
      </a>
    </>
  );
}

export function SourceList({ sources }: { sources: SourcedFact[] }) {
  return (
    <section className="border-t pt-6 text-sm">
      <h2
        className={cn(PUBLIC_H2, "mb-3")}
        id="sources"
      >
        Sources
      </h2>
      <ol aria-labelledby="sources" className="list-decimal pl-6">
        {sources.map(({ sourceUrl, checkedOn }, i) => {
          const url = new URL(sourceUrl);
          const label = sourceTitles[sourceUrl] ?? url.hostname;
          return (
            <li
              id={`source-${i + 1}`}
              key={sourceUrl + checkedOn}
              className="scroll-mt-24 target:bg-muted"
            >
              <a
                href={sourceUrl}
                rel={
                  url.hostname === "cursopus.com"
                    ? undefined
                    : "nofollow noopener noreferrer"
                }
                className={cn(
                  PUBLIC_INLINE_LINK,
                  "inline-flex min-h-11 max-w-full items-center break-words pr-3",
                )}
              >
                {label}
              </a>
              <span className="inline-block text-muted-foreground">
                Checked <time dateTime={checkedOn}>{checkedOn}</time>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-muted-foreground">
        Huntr and Teal are trademarks of their owners. Cursopus is not
        affiliated with them. Facts come from their public pages, checked{" "}
        {CHECKED_ON}. Spot an error?{" "}
        <a className={PUBLIC_INLINE_LINK} href={SUPPORT_MAILTO}>
          {SUPPORT_EMAIL}
        </a>
      </p>
    </section>
  );
}
