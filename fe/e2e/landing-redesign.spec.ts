import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { loadEnv } from "vite";

test.use({
  storageState: { cookies: [], origins: [] },
  contextOptions: { reducedMotion: "reduce" },
});

const desktop = { width: 1440, height: 900 };
const tablet = { width: 768, height: 1024 };
const mobile = { width: 390, height: 844 };
const payments =
  loadEnv("development", process.cwd(), "VITE_FEATURE_PAYMENTS").VITE_FEATURE_PAYMENTS === "true";

// The plan numbers the /pricing meta description is rendered with (publicPlans.ts).
const DESCRIPTION_VALUES: Record<string, number> = {
  freeJobs: 25,
  proJobs: 100,
  freeCredits: 30,
  proCredits: 500,
  price: 24,
};

/** The /pricing lead and meta description, straight from the locale bundle. */
function pricingCopy(language: string) {
  const file = path.resolve(process.cwd(), `src/shared/locales/${language}.json`);
  const bundle = JSON.parse(readFileSync(file, "utf8"));
  const description = (bundle.pricingPage.description as string).replace(
    /{{(\w+)}}/g,
    (_, name: string) => String(DESCRIPTION_VALUES[name]),
  );
  return { lead: bundle.home.pricing.subtitle as string, description };
}

async function seedVisitor(page: Page, language = "en") {
  await page.addInitScript((language) => {
    localStorage.setItem("language", language);
    localStorage.setItem("cookie-consent", JSON.stringify({ choice: "essential" }));
    localStorage.setItem("jobber-theme", JSON.stringify({ state: { theme: "dark" }, version: 0 }));
  }, language);
}

async function checkFaq(page: Page) {
  await expect(page.locator("#faq details")).toHaveCount(6);
  await expect(page.locator("#jobber-jsonld")).toHaveCount(1);
  await expect(page.locator("#jobber-faq-jsonld")).toHaveCount(1);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const graph = JSON.parse(document.querySelector("#jobber-jsonld")?.textContent || "{}");
        const app = graph["@graph"]?.find(
          (node: { "@type": string }) => node["@type"] === "WebApplication",
        );
        const headings = [...document.querySelectorAll('[data-testid="feature-copy"] h3')];
        return (
          headings.length === 4 &&
          headings.every((heading) => app?.featureList.includes(heading.textContent?.trim()))
        );
      }),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() => {
        const normalize = (text: string) => text.replace(/\s+/g, " ").trim();
        const schema = JSON.parse(
          document.querySelector("#jobber-faq-jsonld")?.textContent || "{}",
        );
        const items = [...document.querySelectorAll("#faq details")];
        return (
          schema.mainEntity?.length === 6 &&
          items.every((item, index) => {
            const question = schema.mainEntity[index];
            return (
              normalize(question.name) ===
                normalize(item.querySelector('[data-testid="faq-question"]')?.textContent || "") &&
              normalize(question.acceptedAnswer.text) ===
                normalize(item.querySelector('[data-testid="faq-answer"]')?.textContent || "")
            );
          })
        );
      }),
    )
    .toBe(true);
}

/** The landing navbar's bar row: every control fits without scrolling or clipping. */
async function expectNavbarRowFits(page: Page) {
  const row = page.locator('[data-testid="landing-nav"] > div').first();
  await expect(row).toBeVisible();
  expect(await row.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
}

/** Footer links take the public palette's secondary ink, whichever theme is on. */
async function expectTokenFooter(page: Page) {
  const footer = page.getByTestId("landing-footer");
  const { link, token } = await footer.evaluate((node) => {
    const probe = document.createElement("span");
    probe.style.color = "hsl(var(--landing-ink-secondary))";
    node.appendChild(probe);
    const token = getComputedStyle(probe).color;
    probe.remove();
    return { link: getComputedStyle(node.querySelector("nav a")!).color, token };
  });
  expect(link).toBe(token);
}

async function checkLayout(page: Page, home: boolean, language: string) {
  await expect(page.getByTestId(home ? "landing-home" : "pricing-page")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", language);
  await expect(page.locator("html")).toHaveClass(/dark/);
  if (home) {
    // Home follows the stored theme (seeded dark above): --foreground is 210 30% 95%.
    await expect(page.getByTestId("landing-home")).toHaveCSS("color-scheme", "dark");
    for (const id of ["pricing-title", "faq-title"]) {
      await expect(page.locator(`#${id}`)).toHaveCSS("color", "rgb(238, 242, 246)");
    }
    await expect(page.getByTestId("hero-price-line")).toContainText("24");
    await checkFaq(page);
    if (page.viewportSize()?.width === mobile.width) {
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      await expect(page.getByTestId("hero-picture")).toBeInViewport({ ratio: 1 });
      await expect(page.locator("#how-it-works a")).toHaveCount(4);
      await page.locator("#faq details").evaluateAll((items) => {
        for (const item of items) item.setAttribute("open", "");
      });
      await page.getByTestId("landing-menu-toggle").click();
      // The skip link is sr-only (1×1 px) until it takes focus, so it is not a
      // tap target; it is the only sr-only link on the page.
      const links = page.locator(
        ".landing a:visible:not(.sr-only), #how-it-works a",
      );
      for (const link of await links.all()) {
        // Inactive panels retain their layout while hidden.
        const { width, height } = await link.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return { width: rect.width, height: rect.height };
        });
        expect(width).toBeGreaterThanOrEqual(44);
        expect(height, await link.innerText()).toBeGreaterThanOrEqual(44);
      }
      await page.getByTestId("landing-menu-toggle").click();
    }
  } else {
    // /pricing is on the public shell: the .landing scope follows the stored theme.
    const pricing = page.getByTestId("pricing-page");
    await expect(pricing).toHaveClass(/(^|\s)landing(\s|$)/);
    await expect(pricing).toHaveCSS("color-scheme", "dark");
    await expectNavbarRowFits(page);
    await expectTokenFooter(page);
    await expect(page.locator("#jobber-jsonld, #jobber-faq-jsonld")).toHaveCount(0);
    // The page H1 is the only intro: the lead positions the plans, the numbers stay in the meta.
    const copy = pricingCopy(language);
    await expect(page.locator("h1 + p")).toHaveText(copy.lead);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      copy.description,
    );
    await expect(page.locator("#pricing h2")).toHaveCount(0);
  }
  await expect(page.locator("#pricing table")).toHaveCount(1);
  await expect(page.locator("#pricing tbody > tr")).toHaveCount(7);
  await expect(page.getByTestId("pricing-legal")).toBeVisible();
  await expect(page.getByTestId("pricing-copy-limit")).toBeVisible();
  const pro = page.getByTestId("pricing-pro-cta");
  if (payments) await expect(pro).toBeEnabled();
  else await expect(pro).toBeDisabled();
  const disclosure = page.getByTestId("pricing-credits");
  await disclosure.locator("summary").click();
  await expect(disclosure.locator("p")).toBeVisible();
  await expect(page.locator("main")).not.toContainText(/home\.\w|pricingPage\.\w|{{/);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => innerWidth),
  );
  const clipped = await page
    .locator("main h1, main h2, main h3, main button, #pricing td, #pricing th")
    .evaluateAll((nodes) =>
      nodes
        .filter((node) => node.clientWidth && node.scrollWidth > node.clientWidth + 1)
        .map((node) => node.textContent),
    );
  expect(clipped).toEqual([]);
}

for (const viewport of [desktop, { width: 1024, height: 768 }, tablet, mobile]) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport, deviceScaleFactor: viewport.width === 390 ? 2 : 1 });
    for (const language of ["en", "ru", "uk"]) {
      for (const route of ["/", "/pricing"]) {
        test(`${route} layout in ${language}`, async ({ page }) => {
          await seedVisitor(page, language);
          await page.goto(route);
          await checkLayout(page, route === "/", language);
        });
      }
    }
  });
}

test("tablet language options have 44px touch targets", async ({ page }) => {
  await page.setViewportSize(tablet);
  await seedVisitor(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Change language" }).click();
  const options = page.getByRole("menuitemradio");
  await expect(options).toHaveCount(3);
  for (const option of await options.all()) {
    expect((await option.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
});

for (const viewport of [mobile, tablet]) {
  test(`pricing footer and consent links have 44px targets at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/pricing");
    const consent = page.getByTestId("cookie-consent");
    await expect(consent.locator('a[href="/privacy"]')).toBeVisible();
    await expect(page.locator("footer a").first()).toBeVisible();
    const targets = page.locator("footer a, footer button").or(consent.locator("a"));
    for (const target of await targets.all()) {
      expect((await target.boundingBox())?.height, await target.innerText()).toBeGreaterThanOrEqual(44);
    }
  });
}

async function expectNoOverlap(page: Page, targets: ReturnType<Page["locator"]>) {
  // A link's hit area is its inline fragments, so compare client rects, not the union box.
  const rects = await targets.evaluateAll((nodes) =>
    nodes.flatMap((node, index) =>
      Array.from(node.getClientRects()).map((rect) => ({
        index,
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
      })),
    ),
  );
  expect(rects.length).toBeGreaterThan(1);
  for (const [i, a] of rects.entries()) {
    for (const b of rects.slice(i + 1)) {
      if (a.index === b.index) continue;
      const overlaps =
        a.left < b.right - 0.01 &&
        b.left < a.right - 0.01 &&
        a.top < b.bottom - 0.01 &&
        b.top < a.bottom - 0.01;
      expect(overlaps, `targets ${a.index} and ${b.index} intersect`).toBe(false);
    }
  }
}

for (const language of ["en", "ru", "uk"]) {
  test(`neighbouring tap targets do not overlap at 390px (${language})`, async ({ page }) => {
    await page.addInitScript((language) => localStorage.setItem("language", language), language);
    await page.setViewportSize(mobile);
    await page.goto("/");
    const consent = page.getByTestId("cookie-consent");
    await expect(consent).toBeVisible();
    await expectNoOverlap(page, consent.locator("a, button"));

    await consent.getByRole("button").first().click();
    const finalCta = page.getByTestId("landing-final-cta");
    await finalCta.scrollIntoViewIfNeeded();
    await expectNoOverlap(page, finalCta.locator("a, button"));
  });
}

test("fresh mobile consent stays in flow and can be reopened and changed", async ({ page }) => {
  await page.setViewportSize(mobile);
  await page.goto("/");
  const consent = page.getByTestId("cookie-consent");
  await expect(page.locator("#home-consent-slot").getByTestId("cookie-consent")).toHaveAttribute(
    "data-placement",
    "flow",
  );
  await expect(page.getByTestId("hero-price-line")).toBeInViewport();
  await expect(page.getByTestId("landing-mobile-cta")).toBeInViewport();
  await expect(page.locator("#home-mobile-menu").getByTestId("landing-mobile-cta")).toHaveCount(0);
  const privacy = consent.locator('a[href="/privacy"]');
  await expect(privacy).toBeVisible();
  expect(await privacy.evaluate((node) => node.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  for (const [label, choice] of [
    ["Essential only", "essential"],
    ["Accept all", "accepted"],
  ]) {
    await consent.getByRole("button", { name: label }).click();
    await expect(consent).toHaveCount(0);
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem("cookie-consent") || "{}").choice),
    ).toBe(choice);
    await page.getByTestId("landing-footer").getByText("Cookie settings").click();
    await expect(consent).toBeInViewport();
  }
});

test("consent remeasures on language change and releases fixed spacing on mobile", async ({
  page,
}) => {
  await page.setViewportSize(desktop);
  await page.goto("/");
  const card = page.getByTestId("cookie-consent");
  await expect(card).toHaveAttribute("data-placement", "fixed");
  await page.getByRole("button", { name: "Change language" }).click();
  await page.getByRole("menuitemradio", { name: "Українська" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await checkFaq(page);
  await expect
    .poll(() =>
      card.evaluate((node) => {
        const inset = document.documentElement.style.getPropertyValue("--app-bottom-inset");
        return (
          inset === document.body.style.paddingBottom && parseFloat(inset) >= node.clientHeight
        );
      }),
    )
    .toBe(true);
  await page.setViewportSize(mobile);
  await expect(card).toHaveAttribute("data-placement", "flow");
  await expect
    .poll(() =>
      page.evaluate(() => [
        document.body.style.paddingBottom,
        document.documentElement.style.getPropertyValue("--app-bottom-inset"),
      ]),
    )
    .toEqual(["", ""]);
});

test("keyboard selection preserves stage height and CTA position", async ({ page }) => {
  await seedVisitor(page);
  await page.goto("/#how-it-works");
  const stage = page.getByTestId("feature-stage");
  await expect(stage).toBeVisible();
  await page.getByRole("button", { name: "Change language" }).click();
  await page.getByRole("menuitemradio", { name: "Українська" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "uk");
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
  const geometry = () =>
    page.evaluate(() => [
      document.querySelector('[data-testid="feature-stage"]')?.getBoundingClientRect().height,
      (document.querySelector('[data-testid="tour-cta"]')?.getBoundingClientRect().top ?? 0) +
        scrollY,
    ]);
  const initial = await geometry();
  await expect(page.getByTestId("feature-play-toggle")).toBeDisabled();
  await page.locator("#tab-track").focus();
  for (const [key, id] of [
    ["ArrowLeft", "prepare"],
    ["ArrowRight", "track"],
    ["ArrowRight", "tailor"],
    ["ArrowRight", "write"],
    ["End", "prepare"],
    ["Home", "track"],
  ]) {
    await page.keyboard.press(key);
    const tab = page.locator(`#tab-${id}`);
    await expect(tab).toBeFocused();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(page.locator(`#slide-${id}`)).toBeVisible();
    await expect(stage.locator('[role="tabpanel"][inert][aria-hidden="true"]')).toHaveCount(3);
    expect(await geometry()).toEqual(initial);
  }
});

test("autoplay starts only after the slider enters view", async ({ page }) => {
  test.setTimeout(40000);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize(desktop);
  await seedVisitor(page);
  await page.goto("/");
  await page.mouse.move(1, 1);
  await expect(page.locator("#tab-track")).toHaveAttribute("aria-selected", "true");
  await page.waitForTimeout(8200);
  await expect(page.locator("#tab-track")).toHaveAttribute("aria-selected", "true");
  await page
    .getByTestId("feature-slider")
    .evaluate((node) => node.scrollIntoView({ block: "center" }));
  await expect(page.locator("#tab-tailor")).toHaveAttribute("aria-selected", "true", {
    timeout: 11000,
  });
  await page.getByTestId("feature-play-toggle").click();
  await page.mouse.move(1, 1);
  await page.getByTestId("feature-play-toggle").evaluate((node) => node.blur());
  await page.waitForTimeout(8200);
  await expect(page.locator("#tab-tailor")).toHaveAttribute("aria-selected", "true");
});

test.describe("phone interactions", () => {
  test.use({ viewport: mobile, hasTouch: true, deviceScaleFactor: 2 });

  test("horizontal touch swipes select the next and previous panel", async ({ page }) => {
    await seedVisitor(page);
    await page.goto("/");
    const stage = page.getByTestId("feature-stage");
    await stage.evaluate((node) => node.scrollIntoView({ block: "center" }));
    const session = await page.context().newCDPSession(page);
    for (const [start, end, id] of [
      [285, 105, "tailor"],
      [105, 285, "track"],
    ] as const) {
      await session.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: start, y: 420 }],
      });
      await session.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: end, y: 425 }],
      });
      await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect(page.locator(`#tab-${id}`)).toHaveAttribute("aria-selected", "true");
    }
  });

  test("switching auth forms restores mobile focus, slide and scroll with consent open", async ({
    page,
  }) => {
    await page.goto("/?next=%2Fapp%2Fjobs");
    await page.locator("#tab-write").click();
    const toggle = page.getByTestId("landing-menu-toggle");
    const position = await page.evaluate(() => scrollY);
    await toggle.click();
    await page.locator("#home-mobile-menu").getByText("Log in", { exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Create account", exact: true })
      .click();
    await expect(page).toHaveURL(/\/register\?next=%2Fapp%2Fjobs/);
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    await expect(page.locator("#tab-write")).toHaveAttribute("aria-selected", "true");
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(position);
    const cta = page.getByTestId("landing-mobile-cta");
    await cta.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
  });
});

for (const [id, label] of [
  ["how-it-works", "Features"],
  ["pricing", "Pricing"],
  ["faq", "FAQ"],
]) {
  test(`#${id} works directly, repeatedly and from pricing`, async ({ page }) => {
    await seedVisitor(page);
    await page.setViewportSize(desktop);
    await page.goto(`/#${id}`);
    const heading = page.locator(`#${id} h2`).first();
    await expect(heading).toBeInViewport();
    for (let attempt = 0; attempt < 2; attempt++) {
      await page.evaluate(() => scrollTo(0, 0));
      await page
        .getByTestId("landing-nav")
        .getByText(label, { exact: true })
        .filter({ visible: true })
        .click();
      await expect(heading).toBeInViewport();
    }
    // /pricing declares only its own #pricing in-page; the other anchors go to Home.
    await page.goto("/pricing");
    await page
      .getByTestId("landing-nav")
      .getByRole("link", { name: label, exact: true })
      .filter({ visible: true })
      .click();
    await expect(page).toHaveURL(new RegExp(id === "pricing" ? "/pricing#pricing$" : `/#${id}$`));
    // /pricing's section has no H2 of its own; its table is the anchor target.
    await expect(
      id === "pricing" ? page.locator("#pricing table") : heading,
    ).toBeInViewport();
  });
}

test("anonymous registration returns to the standalone pricing query", async ({ page }) => {
  await seedVisitor(page);
  await page.goto("/pricing?ref=home");
  for (const plan of payments ? ["free", "pro"] : ["free"]) {
    await page.getByTestId(`pricing-${plan}-cta`).click();
    await expect(page).toHaveURL(/\/register\?returnTo=%2Fpricing%3Fref%3Dhome$/);
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/pricing\?ref=home$/);
  }
});

test("signed-in plan actions use app destinations", async ({ page }) => {
  await seedVisitor(page);
  const user = {
    id: "visitor",
    name: "Visitor",
    email: "visitor@example.invalid",
    locale: "en",
    created_at: "2026-01-01",
  };
  await page.addInitScript((user) => {
    localStorage.setItem(
      "jobber-auth",
      JSON.stringify({ state: { user, isAuthenticated: true }, version: 0 }),
    );
    localStorage.setItem("jobber-onboarding-completed", "true");
  }, user);
  await page.route("**/api/v1/**", (route) => {
    const { pathname: path, searchParams } = new URL(route.request().url());
    if (path.endsWith("/jobs")) {
      return route.fulfill({
        json: {
          items: null,
          pagination: {
            total: 0,
            limit: Number(searchParams.get("limit") ?? 20),
            offset: Number(searchParams.get("offset") ?? 0),
          },
        },
      });
    }
    const json = path.endsWith("/profile")
      ? user
      : path.endsWith("/subscription")
        ? { plan: "free", limits: {}, usage: {} }
        : { stages: [], items: [] };
    return route.fulfill({ json });
  });
  for (const route of ["/", "/pricing"]) {
    await page.goto(route);
    const pro = page.getByTestId("pricing-pro-cta");
    if (payments) {
      // Settings consumes the query parameter immediately on mount.
      await Promise.all([page.waitForURL(/\/app\/settings\?choosePlan=1$/), pro.click()]);
      await page.goto(route);
    } else await expect(pro).toBeDisabled();
    if (route === "/pricing") {
      await expectNavbarRowFits(page);
      await expectTokenFooter(page);
      await expect(page.locator("#jobber-jsonld, #jobber-faq-jsonld")).toHaveCount(0);
    }
    await page.getByTestId("pricing-free-cta").click();
    await expect(page).toHaveURL(/\/app\/jobs$/);
    await expect(page.getByRole("heading", { level: 1, name: "Applications" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "You don't have any jobs yet" })).toBeVisible();
  }
});
