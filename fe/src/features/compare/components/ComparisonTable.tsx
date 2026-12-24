import type { SourcedFact } from "@/shared/content/sourcedFact";
import {
  LANDING_FOCUS,
  PUBLIC_CARD,
  PUBLIC_H2,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { CitedFact } from "./SourceList";

interface Props {
  caption: string;
  columns: string[];
  rows: { topic: string; cells: SourcedFact[][] }[];
  sources: SourcedFact[];
}
export function ComparisonTable({ caption, columns, rows, sources }: Props) {
  function renderFacts(facts: SourcedFact[]) {
    if (!facts.length) return "Not checked";
    return facts.map((fact) => (
      <p key={fact.text}>
        <CitedFact fact={fact} sources={sources} />
      </p>
    ));
  }
  return (
    <>
      <section className="sm:hidden">
        <h2 className={cn(PUBLIC_H2, "mb-4")}>{caption}</h2>
        {rows.map(({ topic, cells }) => (
          <section key={topic} className="space-y-3 border-t py-4">
            <h3 className="text-lg font-bold">{topic}</h3>
            {cells.map((facts, index) => (
              <div key={columns[index]} className="text-sm leading-relaxed">
                <h4 className="font-semibold">{columns[index]}</h4>
                {renderFacts(facts)}
              </div>
            ))}
          </section>
        ))}
      </section>
      <div
        className={cn(PUBLIC_CARD, LANDING_FOCUS, "hidden overflow-x-auto sm:block")}
        role="region"
        aria-label={caption}
        tabIndex={0}
      >
        <table className="w-full text-left text-sm leading-relaxed">
          <caption className="p-4 text-left text-xl font-bold text-foreground">
            {caption}
          </caption>
          <thead className="bg-muted">
            <tr>
              <th scope="col" className="p-4">
                Feature
              </th>
              {columns.map((name) => (
                <th className="min-w-48 p-4" scope="col" key={name}>
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ topic, cells }) => (
              <tr key={topic} className="border-t border-border align-top">
                <th className="min-w-32 p-4" scope="row">
                  {topic}
                </th>
                {cells.map((facts, index) => (
                  <td key={columns[index]} className="p-4">
                    {renderFacts(facts)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
