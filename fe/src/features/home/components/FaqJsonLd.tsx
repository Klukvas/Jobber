import { usePageJsonLd } from "@/shared/lib/usePageJsonLd";

interface FaqItem {
  readonly key: string;
  readonly question: string;
  readonly answer: string;
}

interface FaqJsonLdProps {
  readonly items: readonly FaqItem[];
}

export function FaqJsonLd({ items }: FaqJsonLdProps): null {
  usePageJsonLd("jobber-faq-jsonld", {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  });

  return null;
}
