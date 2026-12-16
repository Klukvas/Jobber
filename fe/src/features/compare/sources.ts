import type { SourcedFact } from "@/shared/content/sourcedFact";

export function collectSources(facts: SourcedFact[]) {
  return facts.filter((fact, index) => sourceIndex(facts, fact) === index);
}

export function sourceIndex(sources: SourcedFact[], fact: SourcedFact) {
  return sources.findIndex(
    (s) => s.sourceUrl === fact.sourceUrl && s.checkedOn === fact.checkedOn,
  );
}
