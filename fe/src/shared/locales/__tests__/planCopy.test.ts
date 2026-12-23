import { expect, it } from "vitest";
import en from "../en.json";
import ru from "../ru.json";
import uk from "../uk.json";

const LOCALES = { en, ru, uk } as const;

// Independent baselines, computed from the UTF-8 bytes of the decoded legal
// paragraph. Not derived from the bundles under test.
const LEGAL_COPY_SHA256 = {
  en: "513724faddc97553cacab56328512b46cd0f92559d9724e8156c6bdc93132296",
  ru: "89601ae55ba28f98373ca58b59c9845a9befeda5ae757fe804eef21baab711fc",
  uk: "7b520d3315539ee9654f5e6d622ac971ac3e65d366ed3485dc6373f77c6f2d6b",
} as const;

const EN_LEGAL_COPY =
  "AI use is subject to credit, input-size and safety spending limits. Requests may stop before all credits are used. Unused Pro credits do not roll over. AI costs vary by action; the exact credit cost is shown before you start. Pro renews monthly until cancelled in Settings > Subscription > Manage Subscription or the Creem customer portal. The final price and any taxes are shown at checkout. A full refund is available on request within 14 days of the initial purchase; mandatory consumer rights are unaffected.";

// Phrases that promise credits come back, or are charged only on success.
const CREDIT_FAILURE_CLAIMS =
  /reserved|return(?:s|ed)? (?:their|the|your)|failed operation|usable result|резерв|возвращ|не списыва|списываются только|повертаєтьс|повертаю|не списуєтьс|списуються лише/i;

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

it.each(Object.entries(LOCALES))(
  "keeps pricing and policy truthful in %s",
  (_locale, copy) => {
    const pricing = copy.home.pricing;
    const modal = copy.settings.subscription.pricing;
    const freeAnswer = copy.home.faq.items.free.a;

    expect(modal.proPrice).toContain("24");
    expect(modal.freeAI).toContain("30");
    expect(modal.proAI).toContain("500");
    expect(modal.proCoverLetters).toContain("10");
    expect(modal.popular).not.toMatch(/^(Popular|Популярный|Популярний)$/i);
    expect(modal.proMcp).toContain("MCP");
    expect(JSON.stringify(pricing)).not.toMatch(
      /unlimited|безлимитн|безлімітн/i,
    );

    // The commercial figures are interpolated from one module, never typed.
    for (const variable of [
      "{{price}}",
      "{{freeJobs}}",
      "{{proJobs}}",
      "{{freeCredits}}",
      "{{proCredits}}",
    ]) {
      expect(freeAnswer).toContain(variable);
    }
    expect(freeAnswer).not.toContain("Enterprise");
    expect(pricing.freeCredits).toContain("{{freeRuns}}");
    expect(pricing.proCredits).toContain("{{proRuns}}");
    expect(pricing.creditsBody).toContain("{{tailoring}}");
    expect(pricing.copyLimit).toBeTruthy();

    expect(copy.credits.allowance).toBeTruthy();
    expect(copy.credits.freePeriod).toBeTruthy();
    expect(copy.credits.proPeriod).toBeTruthy();
  },
);

it.each(Object.entries(LOCALES))(
  "keeps the credit-failure guarantee out of the landing copy in %s",
  (_locale, copy) => {
    const landing = JSON.stringify([
      copy.home.faq,
      copy.home.pricing,
      copy.home.schema,
      copy.pricingPage,
    ]);
    expect(landing).not.toMatch(CREDIT_FAILURE_CLAIMS);
  },
);

it("states the agreed credit sentence in the English free answer", () => {
  expect(en.home.faq.items.free.a).toContain(
    "AI actions share credits. The cost is shown before you start. Unused Pro credits do not roll over.",
  );
});

it.each(Object.entries(LOCALES))(
  "freezes the protected legal paragraph in %s",
  async (locale, copy) => {
    const legal = copy.home.pricing.comparison;
    expect(await sha256Hex(legal)).toBe(
      LEGAL_COPY_SHA256[locale as keyof typeof LEGAL_COPY_SHA256],
    );
  },
);

it("keeps the English legal paragraph byte for byte", () => {
  expect(en.home.pricing.comparison).toBe(EN_LEGAL_COPY);
});
