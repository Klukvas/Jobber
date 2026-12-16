import type { FaqItem } from "../competitors";

export function FaqList({ items }: { items: readonly FaqItem[] }) {
  return (
    <section>
      <h2 className="mb-4 text-2xl font-bold">Frequently asked questions</h2>
      <dl className="divide-y">
        {items.map(({ question, answer }) => (
          <div className="py-4" key={question}>
            <dt className="font-semibold">{question}</dt>
            <dd className="mt-2 text-muted-foreground">{answer}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
