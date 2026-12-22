import { act, render, cleanup } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import en from "@/shared/locales/en.json";
import ru from "@/shared/locales/ru.json";
import uk from "@/shared/locales/uk.json";
import i18n from "@/shared/lib/i18n";

import { FaqSection } from "../FaqSection";
import { usePageMeta } from "@/shared/lib/usePageMeta";

import { JsonLd } from "../JsonLd";

const features = vi.hoisted(() => ({ PAYMENTS: true }));
vi.mock("@/shared/lib/features", () => ({
  FEATURES: {
    get PAYMENTS() {
      return features.PAYMENTS;
    },
  },
}));

const LOCALES = { en, ru, uk } as const;
type LocaleName = keyof typeof LOCALES;
const LOCALE_NAMES = Object.keys(LOCALES) as LocaleName[];
const FAQ_ORDER = ["what", "free", "aiMatch", "import", "privacy", "install"];
const GRAPH_ID = "jobber-jsonld";
const FAQ_ID = "jobber-faq-jsonld";

const CREDIT_FAILURE_CLAIMS =
  /reserved|return(?:s|ed)? (?:their|the|your)|failed operation|usable result|резерв|возвращ|списываются только|повертаєтьс|списуються лише/i;
// One-click saving from any board, or importing from a pasted URL alone.
const UNSUPPORTED_IMPORT_PROMISES =
  /one click|one-click|один клик|в один клик|один клік|в один клік|\b(?:using|via|by|with|from)\s+(?:a\s+)?(?:url|link)\b|по ссылке|через ссылку|за посиланням|через посилання/i;

// Home's own metadata hook, as Home.tsx calls it.
function HomeMeta() {
  usePageMeta({
    titleKey: "seo.home.title",
    descriptionKey: "seo.home.description",
  });
  return null;
}

function renderLanding() {
  return render(
    <MemoryRouter>
      <HomeMeta />
      <JsonLd />
      <FaqSection />
    </MemoryRouter>,
  );
}

function readScript(id: string) {
  const script = document.getElementById(id);
  if (!script) throw new Error(`missing script ${id}`);
  return JSON.parse(script.textContent ?? "");
}

function normalise(text: string | null | undefined): string {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

async function switchTo(language: LocaleName) {
  await act(async () => {
    await i18n.changeLanguage(language);
  });
}

function flatten(node: unknown, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  if (typeof node === "string") {
    out.set(prefix, node);
  } else if (node && typeof node === "object") {
    for (const [key, value] of Object.entries(node)) {
      for (const [k, v] of flatten(value, prefix ? `${prefix}.${key}` : key)) {
        out.set(k, v);
      }
    }
  }
  return out;
}

const tokens = (text: string) =>
  [...(text.match(/\{\{\s*\w+\s*\}\}|<\/?\d+>/g) ?? [])].sort();

beforeEach(() => {
  features.PAYMENTS = true;
});

afterEach(async () => {
  cleanup();
  document.getElementById(GRAPH_ID)?.remove();
  document.getElementById(FAQ_ID)?.remove();
  await i18n.changeLanguage("en");
});

describe("FAQ parity with its structured data", () => {
  it.each(LOCALE_NAMES)("lists the same six questions and answers in %s", async (locale) => {
    await switchTo(locale);
    const { container } = renderLanding();

    const items = [...container.querySelectorAll("details")];
    expect(items.map((item) => item.getAttribute("data-faq-key"))).toEqual(
      FAQ_ORDER,
    );

    const schema = readScript(FAQ_ID);
    expect(schema["@type"]).toBe("FAQPage");
    expect(schema.mainEntity).toHaveLength(6);

    items.forEach((item, index) => {
      const entity = schema.mainEntity[index];
      const question = item.querySelector("[data-testid=faq-question]");
      const answer = item.querySelector("[data-testid=faq-answer]");
      expect(normalise(entity.name)).toBe(normalise(question?.textContent));
      expect(normalise(entity.acceptedAnswer.text)).toBe(
        normalise(answer?.textContent),
      );
    });
  });

  it.each(LOCALE_NAMES)("leaves no placeholders, markers or banned promises in %s", async (locale) => {
    await switchTo(locale);
    const { container } = renderLanding();

    const visible = container.textContent ?? "";
    const schemas = JSON.stringify([readScript(FAQ_ID), readScript(GRAPH_ID)]);
    for (const text of [visible, schemas]) {
      expect(text).not.toMatch(/\{\{|<\/?\d+>|home\./);
      expect(text).not.toMatch(CREDIT_FAILURE_CLAIMS);
      expect(text).not.toMatch(UNSUPPORTED_IMPORT_PROMISES);
    }
  });

  it("interpolates the shared commercial figures into the English free answer", async () => {
    const { container } = renderLanding();
    const answer = normalise(
      container.querySelector("[data-faq-key=free] [data-testid=faq-answer]")
        ?.textContent,
    );
    expect(answer).toBe(
      "Yes. Free includes 25 tracked applications, 1 uploaded resume, 2 built resumes, 1 cover letter and 30 AI credits once per account. Pro ($24/month) includes 100 tracked applications, 10 uploaded resumes, 10 built resumes, 10 cover letters and 500 AI credits per confirmed paid billing period. AI actions share credits. The cost is shown before you start. Unused Pro credits do not roll over.",
    );
  });

  it("links the import, privacy and install answers", () => {
    const { container } = renderLanding();
    const href = (key: string) =>
      container
        .querySelector(`[data-faq-key=${key}] [data-testid=faq-answer] a`)
        ?.getAttribute("href");
    expect(href("import")).toContain("chromewebstore.google.com");
    expect(href("install")).toContain("chromewebstore.google.com");
    expect(href("privacy")).toBe("/privacy");
  });
});

describe("Home graph", () => {
  it("contains exactly the WebApplication, WebSite and Organization nodes", () => {
    renderLanding();
    const graph = readScript(GRAPH_ID);
    expect(graph["@graph"].map((node: { "@type": string }) => node["@type"])).toEqual(
      ["WebApplication", "WebSite", "Organization"],
    );
  });

  it.each(LOCALE_NAMES)("localises the application node in %s", async (locale) => {
    await switchTo(locale);
    renderLanding();
    const copy = LOCALES[locale];
    const app = readScript(GRAPH_ID)["@graph"][0];

    expect(app.description).toBe(copy.home.schema.description);
    expect(app.featureList).toEqual([
      copy.home.tour.track.title,
      copy.home.tour.tailor.title,
      copy.home.tour.tailor.point3,
      copy.home.tour.write.title,
      copy.home.tour.prepare.title,
      copy.home.extras.progress.title,
    ]);
    expect(app.offers.map((offer: { name: string }) => offer.name)).toEqual([
      copy.home.pricing.free,
      copy.home.pricing.pro,
    ]);
    expect(app.offers[0].description).toBe(
      copy.home.schema.freeOffer.replace("{{freeCredits}}", "30"),
    );
    expect(app.offers[1].description).toBe(
      copy.home.schema.proOffer.replace("{{proCredits}}", "500"),
    );
  });

  it("keeps the offers aligned with visible pricing when payments are on", () => {
    renderLanding();
    const [free, pro] = readScript(GRAPH_ID)["@graph"][0].offers;
    expect(free).toMatchObject({
      price: "0",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
    });
    expect(pro).toMatchObject({
      price: "24",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
    });
    expect(pro.url).toBeUndefined();
  });

  it("marks Pro out of stock, without a purchase URL, when payments are off", () => {
    features.PAYMENTS = false;
    renderLanding();
    const [free, pro] = readScript(GRAPH_ID)["@graph"][0].offers;
    expect(free.availability).toBe("https://schema.org/InStock");
    expect(pro.price).toBe("24");
    expect(pro.availability).toBe("https://schema.org/OutOfStock");
    expect(pro.url).toBeUndefined();
  });
});

describe("structured-data lifecycle", () => {
  it("replaces prerendered scripts instead of keeping the inherited ones", () => {
    for (const id of [GRAPH_ID, FAQ_ID]) {
      const stale = document.createElement("script");
      stale.id = id;
      stale.type = "application/ld+json";
      stale.textContent = '{"stale":true}';
      document.head.appendChild(stale);
    }

    renderLanding();

    for (const id of [GRAPH_ID, FAQ_ID]) {
      expect(document.querySelectorAll(`script#${id}`)).toHaveLength(1);
      expect(document.getElementById(id)?.textContent).not.toContain("stale");
    }
  });

  it("follows a language switch without duplicating scripts", async () => {
    const { container } = renderLanding();
    expect(readScript(GRAPH_ID)["@graph"][0].description).toBe(
      en.home.schema.description,
    );

    await switchTo("ru");

    expect(document.documentElement.lang).toBe("ru");
    expect(document.title).toBe(ru.seo.home.title);
    expect(
      document.querySelector('meta[name="description"]')?.getAttribute("content"),
    ).toBe(ru.seo.home.description);
    expect(readScript(GRAPH_ID)["@graph"][0].description).toBe(
      ru.home.schema.description,
    );
    expect(readScript(FAQ_ID).mainEntity[0].name).toBe(
      ru.home.faq.items.what.q,
    );
    expect(container.querySelector("[data-faq-key=what] summary")?.textContent).toContain(
      ru.home.faq.items.what.q,
    );
    for (const id of [GRAPH_ID, FAQ_ID]) {
      expect(document.querySelectorAll(`script#${id}`)).toHaveLength(1);
    }

    await switchTo("uk");
    expect(document.documentElement.lang).toBe("uk");
    expect(document.title).toBe(uk.seo.home.title);
    expect(readScript(FAQ_ID).mainEntity[0].name).toBe(
      uk.home.faq.items.what.q,
    );
  });

  it("removes both scripts on unmount", () => {
    const { unmount } = renderLanding();
    unmount();
    expect(document.getElementById(GRAPH_ID)).toBeNull();
    expect(document.getElementById(FAQ_ID)).toBeNull();
  });
});

describe("landing copy contract", () => {
  const namespaces = ["home", "pricingPage"] as const;

  it.each(["ru", "uk"] as const)("keeps placeholders and rich-text markers identical to English in %s", (locale) => {
    const english = flatten(en);
    const translated = flatten(LOCALES[locale]);
    for (const [key, source] of english) {
      if (!namespaces.some((ns) => key.startsWith(`${ns}.`))) continue;
      expect(tokens(translated.get(key) ?? ""), key).toEqual(tokens(source));
    }
  });

  it.each(["ru", "uk"] as const)("translates the new landing leaves in %s", (locale) => {
    const english = flatten(en);
    const translated = flatten(LOCALES[locale]);
    // Brand names, plan names and fictional proper names stay as they are.
    const invariant = new Set([
      "home.nav.faq",
      "home.pricing.free",
      "home.pricing.pro",
      "home.hero.picture.company",
      "home.footer.landingCopyright",
      "home.footer.github",
      "home.extras.assistant.title",
      "home.pictures.letter.resume",
      "home.pictures.match.resume",
      "home.tour.tailor.tab",
      "home.pricing.proCta",
    ]);
    const untranslated = [...english]
      .filter(
        ([key]) =>
          (key.startsWith("home.") && !key.startsWith("home.showcase.")) ||
          key === "pricingPage.description",
      )
      .filter(([key, value]) => translated.get(key) === value && !invariant.has(key))
      .map(([key]) => key);
    expect(untranslated).toEqual([]);
  });
});
