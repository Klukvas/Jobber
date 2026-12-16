import { expect, it } from "vitest";
import { GUIDES } from "@/features/guides/guides";
import { CHECKED_ON, COMPETITORS } from "./competitors";
import { HUB, SUMMARY_ROWS } from "./hub";

const pages = [...COMPETITORS, ...GUIDES];
const banned =
  /\b(only|unique|(?<!an owner adds the connector )first|best|leading|cheapest|unlike|better than|outdated|overpriced|guarantee\w*|ATS-proof|honest|fair|fastest|number one|TODO|TBD|lorem|chatgpt|edit-by-edit|hidden fees)\b|#1/i;

it("uses distinct kebab-case slugs", () => {
  const slugs = pages.map((p) => p.slug);
  expect(new Set(slugs).size).toBe(slugs.length);
  for (const slug of slugs) expect(slug).toMatch(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
});
it.each([...pages, HUB])(
  "checks copy and final metadata for $heading",
  (page) => {
    expect(page.metaTitle).toMatch(/\bCursopus\b/);
    expect(page.metaTitle.length).toBeLessThanOrEqual(60);
    expect(page.metaDescription.length).toBeLessThanOrEqual(155);
    expect(page.faq.length).toBeGreaterThanOrEqual(4);
    expect(page.faq.length).toBeLessThanOrEqual(6);
    expect(
      JSON.stringify(page, (key, value) =>
        key === "sourceUrl" ? undefined : value,
      ),
    ).not.toMatch(banned);
  },
);
it.each(COMPETITORS)("credits at least three strengths of $name", (c) => {
  expect(c.theyAreBetter.length).toBeGreaterThanOrEqual(3);
  for (const row of c.rows) expect(row.competitor.length).toBeGreaterThan(0);
});
it("dates every fact and cites a secure source", () => {
  const facts = [
    ...COMPETITORS.flatMap((c) => [
      ...c.theyAreBetter,
      ...c.rows.flatMap((row) => [row.cursopus, ...row.competitor]),
    ]),
    ...SUMMARY_ROWS.flatMap((row) => row.cells.flat()),
    HUB.simplify,
  ];
  for (const { text, sourceUrl, checkedOn } of facts) {
    expect(text).not.toMatch(banned);
    expect(new URL(sourceUrl).protocol).toBe("https:");
    expect(new Date(checkedOn).toISOString().slice(0, 10)).toBe(checkedOn);
    expect(checkedOn <= CHECKED_ON).toBe(true);
  }
});
