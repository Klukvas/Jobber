import { expect, it } from "vitest";
import en from "../en.json";
import ru from "../ru.json";
import uk from "../uk.json";

const claims =
  /\bthe only\b|(?:\bfirst|#1|\bnumber one)\s+(?:tool|app|ai|platform|service)\b|guarantee|ATS[- ]?(?:proof|pass|friendly guaranteed)|\d+\s?%|\d[\d,.]*\+?\s+(?:users|people|пользовател|користувач|людей|человек)|★|единственн|єдин|гарант/i;

it.each([
  ["en", en, "Emphasize existing source evidence relevant to this job."],
  ["ru", ru, "Выделить подтверждённый опыт, релевантный вакансии."],
  ["uk", uk, "Виділити підтверджений досвід, релевантний вакансії."],
] as const)("keeps tailoring copy grounded in %s", (_locale, copy, reason) => {
  const {
    home,
    featurePages: { resumeTailoring: page },
  } = copy;
  const visible = JSON.stringify([
    copy.seo.home,
    home.hero,
    home.howItWorks,
    home.cta,
    home.features.title,
    home.features.subtitle,
    home.features.resumeTailoring,
    home.faq.items.what,
    page,
  ]);
  expect(visible).not.toMatch(claims);
  expect(visible).not.toMatch(/edit-by-edit/i);
  for (const title of [copy.seo.home.title, page.meta.title])
    expect(title).toContain("Cursopus");
  expect(visible.replaceAll("Cursopus", "")).not.toMatch(/cursopus/i);
  expect(home.showcase.summaryReason).toBe(reason);
  expect(home.showcase.experienceReason).toBe(reason);
});
