import { Link } from "react-router-dom";
import { COMPETITORS } from "@/features/compare/competitors";
import { HUB, SUMMARY_ROWS } from "@/features/compare/hub";
import { collectSources } from "@/features/compare/sources";
import {
  LANDING_FOCUS,
  PUBLIC_BODY,
  PUBLIC_CARD,
  PUBLIC_H2,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { ReadingPage } from "@/features/compare/components/ReadingPage";
import { ComparisonTable } from "@/features/compare/components/ComparisonTable";
import {
  CitedFact,
  SourceList,
} from "@/features/compare/components/SourceList";

export default function CompareHub() {
  const sources = collectSources([
    ...SUMMARY_ROWS.flatMap((row) => row.cells.flat()),
    HUB.simplify,
  ]);
  return (
    <ReadingPage
      path="/compare"
      page={HUB}
      notes={<SourceList sources={sources} />}
    >
      <ComparisonTable
        caption="Job trackers at a glance"
        columns={["Cursopus", "Huntr", "Teal"]}
        rows={SUMMARY_ROWS}
        sources={sources}
      />
      <section>
        <h2 className={PUBLIC_H2}>
          How to choose
        </h2>
        {HUB.choices.map(([heading, body]) => (
          <div key={heading} className="mt-5">
            <h3 className="text-lg font-semibold">{heading}</h3>
            <p className={PUBLIC_BODY}>{body}</p>
          </div>
        ))}
        <p className="mt-5">
          <CitedFact fact={HUB.simplify} sources={sources} />
        </p>
      </section>
      <div className="grid gap-5 sm:grid-cols-2">
        {COMPETITORS.map((c) => (
          <Link
            className={cn(
              PUBLIC_CARD,
              "p-5 transition-colors hover:border-foreground/20",
              LANDING_FOCUS,
            )}
            key={c.slug}
            to={`/compare/${c.slug}`}
          >
            <h2 className="mb-3 text-xl font-bold text-foreground">
              Cursopus vs {c.name} →
            </h2>
            {c.intro}
          </Link>
        ))}
      </div>
    </ReadingPage>
  );
}
