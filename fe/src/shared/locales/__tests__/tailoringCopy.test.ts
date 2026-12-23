import { expect, it } from "vitest";
import en from "../en.json";
import ru from "../ru.json";
import uk from "../uk.json";

const claims =
  /\bthe only\b|(?:\bfirst|#1|\bnumber one)\s+(?:tool|app|ai|platform|service)\b|guarantee|ATS[- ]?(?:proof|pass|friendly guaranteed)|\d+\s?%|\d[\d,.]*\+?\s+(?:users|people|пользовател|користувач|людей|человек)|★|единственн|єдин|гарант/i;

// The old promises: one click saves any job from any board, or a URL alone imports it.
const UNSUPPORTED_IMPORT_PROMISES =
  /one click|one-click|один клик|в один клик|один клік|в один клік|\b(?:using|via|by|with|from)\s+(?:a\s+)?(?:url|link)\b|по ссылке|через ссылку|за посиланням|через посилання/i;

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
    home.cta,
    home.tour,
    home.limits,
    home.features.resumeTailoring.title,
    home.faq.items,
    page,
  ]);
  expect(visible).not.toMatch(claims);
  expect(visible).not.toMatch(UNSUPPORTED_IMPORT_PROMISES);
  expect(visible).not.toMatch(/edit-by-edit/i);
  for (const title of [copy.seo.home.title, page.meta.title])
    expect(title).toContain("Cursopus");
  expect(visible.replaceAll("Cursopus", "")).not.toMatch(/cursopus/i);
  expect(home.showcase.summaryReason).toBe(reason);
  expect(home.showcase.experienceReason).toBe(reason);
});
