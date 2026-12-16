import { Link } from "react-router-dom";
import type { Competitor } from "../competitors";
import { collectSources } from "../sources";
import { ReadingPage } from "./ReadingPage";
import { ComparisonTable } from "./ComparisonTable";
import { CitedFact, SourceList } from "./SourceList";

export function ComparePage({ competitor }: { competitor: Competitor }) {
  const { name, slug, theyAreBetter, pickThemIf, pickCursopusIf } = competitor;
  const rows = competitor.rows.map((row) => ({
    topic: row.topic,
    cells: [[row.cursopus], row.competitor],
  }));
  const sources = collectSources([
    ...rows.flatMap((row) => row.cells.flat()),
    ...theyAreBetter,
  ]);
  return (
    <ReadingPage
      page={competitor}
      path={`/compare/${slug}`}
      notes={<SourceList sources={sources} />}
    >
      <ComparisonTable
        caption={`Cursopus vs ${name}`}
        columns={["Cursopus", name]}
        rows={rows}
        sources={sources}
      />
      <section>
        <h2 className="mb-4 text-2xl font-bold">Where {name} is better</h2>
        <ul className="list-disc pl-5">
          {theyAreBetter.map((fact) => (
            <li key={fact.text}>
              <CitedFact fact={fact} sources={sources} />
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2 className="mb-5 text-2xl font-bold">Who should pick which?</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          {[
            { product: name, points: pickThemIf },
            { product: "Cursopus", points: pickCursopusIf },
          ].map(({ product, points }) => (
            <div key={product} className="border-t pt-4">
              <h3 className="text-lg font-semibold">Pick {product} if</h3>
              <ul className="mt-3 list-disc space-y-3 pl-5">
                {points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-6">AI can still be wrong. Review every edit.</p>
        <Link
          className="inline-flex min-h-11 items-center text-primary-ink underline"
          to="/docs/mcp"
        >
          Connect Claude to Cursopus with MCP
        </Link>
      </section>
    </ReadingPage>
  );
}
