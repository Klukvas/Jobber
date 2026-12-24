import { PUBLIC_H2 } from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import type { FaqItem } from "../competitors";

export function FaqList({ items }: { items: readonly FaqItem[] }) {
  return (
    <section>
      <h2 className={cn(PUBLIC_H2, "mb-4")}>Frequently asked questions</h2>
      <dl className="divide-y">
        {items.map(({ question, answer }) => (
          <div className="py-4" key={question}>
            <dt className="font-semibold">{question}</dt>
            <dd className="mt-2 text-[hsl(var(--landing-ink-secondary))]">{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
