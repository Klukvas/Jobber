import { expect, it } from "vitest";
import en from "../en.json";
import ru from "../ru.json";
import uk from "../uk.json";

it.each(Object.entries({ en, ru, uk }))("keeps paywall copy factual in %s", (_locale, copy) => {
  const { pricing } = copy.settings.subscription;
  const { upgradeDescription } = copy.settings.aiAssistants;
  const messages = [
    JSON.stringify(copy.paywall), pricing.modalTitle, pricing.modalSubtitle,
    pricing.outcome1, pricing.outcome2, pricing.outcome3, pricing.popular,
    pricing.choosePlan, copy.home.pricing.title, copy.home.pricing.subtitle,
    copy.home.pricing.proCta, upgradeDescription, copy.settings.aiAssistants.upgrade,
    copy.settings.subscription.upgrade,
  ].join(" ").replace(/\{\{[^}]+\}\}/g, "");
  expect(messages).not.toMatch(/\d/);
  expect(messages).not.toMatch(/\bonly\b|guarantee|get hired|supercharge|unlock|✨|#1|только|лише|тільки|гарант|разблокир|розблок|получите работу|отримайте роботу/i);
  expect(upgradeDescription).toContain("Cursopus");
  expect(messages.replaceAll("Cursopus", "")).not.toMatch(/cursopus|jobber/i);
  expect(copy.paywall.cta.getPro).toContain("{{price}}");
});
