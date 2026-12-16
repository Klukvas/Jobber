import { Link } from "react-router-dom";
import { COMPETITORS } from "@/features/compare/competitors";
import { HUB, SUMMARY_ROWS } from "@/features/compare/hub";
import { collectSources } from "@/features/compare/sources";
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
        <h2 className="text-2xl font-bold">How to choose</h2>
        {HUB.choices.map(([heading, body]) => (
          <div key={heading} className="mt-5">
            <h3 className="font-semibold">{heading}</h3>
            <p>{body}</p>
          </div>
        ))}
        <p className="mt-5">
          <CitedFact fact={HUB.simplify} sources={sources} />
        </p>
      </section>
      <div className="grid gap-5 sm:grid-cols-2">
        {COMPETITORS.map((c) => (
          <Link
            className="rounded-lg border p-5 hover:border-primary"
            key={c.slug}
            to={`/compare/${c.slug}`}
          >
            <h2 className="mb-3 text-xl font-bold text-primary-ink">
              Cursopus vs {c.name} →
            </h2>
            {c.intro}
          </Link>
        ))}
      </div>
    </ReadingPage>
  );
}
