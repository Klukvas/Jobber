// Light/dark themes on the public landing scope (Home and the /login route,
// which renders Home with the auth dialog over it).
//
// The first-paint script is /theme-init.js (not inline), so these tests block
// only the bundle in assets/ and leave it running.
//
// Needs no backend, but the first-paint tests read the prerendered snapshot.
// Run against `vite preview --port 3000` of an `npm run build:prerender` build,
// with `--no-deps`: the repo `setup` project logs in to a backend, and the
// config's webServer would otherwise start the dev server, where the JS-blocked
// tests fail because nothing is prerendered.
//   npx playwright test e2e/public-themes.spec.ts --no-deps
import { expect, test, type Page } from "@playwright/test";
import { loadEnv } from "vite";

test.use({ storageState: { cookies: [], origins: [] } });

const ROUTES = ["/", "/login"] as const;
const THEME_KEY = "jobber-theme";
const CONSENT_KEY = "cookie-consent";

/** Channels of --background and --card from the dark tokens (#0e121b, #1b202c). */
const DARK_BACKGROUND = "rgb(14, 18, 27)";
const DARK_CARD = "rgb(27, 32, 44)";
const LIGHT_CARD = "rgb(255, 255, 255)";
const MIN_TARGET = 44;

/** Copied from Caddyfile (Content-Security-Policy); update both together. No 'unsafe-inline' for scripts. */
const PRODUCTION_CSP =
  "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://www.googletagmanager.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com; connect-src 'self' https://nbg1.your-objectstorage.com https://o4511050131505152.ingest.de.sentry.io https://cloudflareinsights.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://eu.i.posthog.com; form-action 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
const payments =
  loadEnv("development", process.cwd(), "VITE_FEATURE_PAYMENTS").VITE_FEATURE_PAYMENTS === "true";

type Theme = "light" | "dark";

interface Seed {
  readonly theme?: Theme;
  readonly consent?: boolean;
  readonly language?: string;
}

async function seed(page: Page, { theme, consent = true, language = "en" }: Seed = {}) {
  await page.addInitScript(
    ({ theme, consent, language, themeKey, consentKey }) => {
      // Only seed once: a reload must keep what the page itself stored.
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("language", language);
      if (consent) localStorage.setItem(consentKey, JSON.stringify({ choice: "essential" }));
      if (theme) localStorage.setItem(themeKey, JSON.stringify({ state: { theme }, version: 0 }));
    },
    { theme, consent, language, themeKey: THEME_KEY, consentKey: CONSENT_KEY },
  );
}

const storedTheme = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key) || "null")?.state?.theme ?? null,
    THEME_KEY,
  );

const background = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((node) => getComputedStyle(node).backgroundColor);

for (const route of ROUTES) {
  test.describe(`public themes on ${route}`, () => {
    test("paints the stored dark theme before any script loads", async ({ page }) => {
      await seed(page, { theme: "dark" });
      await page.route("**/assets/*.js", (request) => request.abort());
      await page.goto(route);
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(page.locator(".landing").first()).toBeVisible();
      expect(await background(page, ".landing")).toBe(DARK_BACKGROUND);
      await expect(page.locator(".landing").first()).toHaveCSS("color-scheme", "dark");
    });

    test("a first visit with nothing stored paints light", async ({ page }) => {
      await seed(page);
      await page.route("**/assets/*.js", (request) => request.abort());
      await page.goto(route);
      await expect(page.locator("html")).toHaveClass(/light/);
      await expect(page.locator(".landing").first()).toHaveCSS("color-scheme", "light");
    });
  });
}

test("the first-paint theme script runs under the production CSP", async ({ page }) => {
  await seed(page, { theme: "dark" });
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  await page.exposeFunction("reportViolation", (directive: string) => violations.push(directive));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) =>
      (window as unknown as { reportViolation(d: string): void }).reportViolation(
        event.violatedDirective,
      ),
    );
  });
  await page.route("**/assets/*.js", (request) => request.abort());
  await page.route(/\/(?:login)?$/, async (route) => {
    if (route.request().resourceType() !== "document") return route.continue();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), "content-security-policy": PRODUCTION_CSP },
    });
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(violations).toEqual([]);
});

test("the auth dialog on top of the page follows the stored theme", async ({ page }) => {
  await seed(page, { theme: "dark" });
  await page.goto("/login");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(page.locator("html")).toHaveClass(/dark/);
  const [red] = await dialog.evaluate((node) =>
    getComputedStyle(node).backgroundColor.match(/\d+/g)!.map(Number),
  );
  expect(red).toBeLessThan(80);
});

test.describe("Home theme controls", () => {
  const route = "/";

  test("the desktop toggle flips, persists and keeps focus", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page);
    await page.goto(route);
    const toggle = page.getByTestId("landing-theme-toggle");
    await expect(toggle).toHaveAttribute("aria-label", "Switch to dark mode");

    await toggle.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(".landing").first()).toHaveCSS("color-scheme", "dark");
    await expect(toggle).toHaveAttribute("aria-label", "Switch to light mode");
    await expect(toggle).toBeFocused();
    expect(await storedTheme(page)).toBe("dark");

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);

    await page.getByTestId("landing-theme-toggle").focus();
    await page.keyboard.press("Enter");
    await expect(page.locator("html")).toHaveClass(/light/);
    expect(await storedTheme(page)).toBe("light");
  });

  test("the mobile menu choice flips the theme and keeps the menu open", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);
    await page.goto(route);
    const menuToggle = page.getByTestId("landing-menu-toggle");
    await menuToggle.click();
    const group = page.getByRole("group", { name: "Theme" });
    const dark = group.getByRole("button", { name: "Dark" });
    await expect(group.getByRole("button", { name: "Light" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await dark.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(dark).toHaveAttribute("aria-pressed", "true");
    await expect(dark).toBeFocused();
    await expect(menuToggle).toHaveAttribute("aria-expanded", "true");
    expect(await storedTheme(page)).toBe("dark");
  });

  test("switching language while dark keeps dark", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, { theme: "dark" });
    await page.goto(route);
    await page.getByTestId("landing-menu-toggle").click();
    await page.getByRole("button", { name: "RU" }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "ru");
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await storedTheme(page)).toBe("dark");
    expect(await background(page, ".landing")).toBe(DARK_BACKGROUND);
  });

  for (const width of [320, 390, 768]) {
    test(`navbar, footer and consent targets are at least 44px at ${width}px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await seed(page, { theme: "dark", consent: false });
      await page.goto(route);
      await expect(page.getByTestId("cookie-consent")).toBeVisible();
      if (width < 768) await page.getByTestId("landing-menu-toggle").click();

      // From the `sm` breakpoint the consent card is a compact mouse layout (36px
      // buttons, inline link; CookieConsent is not part of this change), so it is
      // only held to 44px on phones.
      const chrome = page
        .getByTestId("landing-nav")
        .locator("a:visible, button:visible")
        .or(page.getByTestId("landing-footer").locator("a:visible, button:visible"));
      const targets =
        width < 640
          ? chrome.or(page.getByTestId("cookie-consent").locator("a:visible, button:visible"))
          : chrome;
      for (const target of await targets.all()) {
        const { width: w, height: h, label } = await target.evaluate((node) => {
          const rect = node.getBoundingClientRect();
          return {
            width: rect.width,
            height: rect.height,
            label: node.getAttribute("aria-label") || node.textContent?.trim() || node.tagName,
          };
        });
        expect(w, `${label} width`).toBeGreaterThanOrEqual(MIN_TARGET - 0.5);
        expect(h, `${label} height`).toBeGreaterThanOrEqual(MIN_TARGET - 0.5);
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      ).toBe(true);
    });
  }

  for (const theme of ["light", "dark"] as const) {
    test(`the consent card and the strip below the footer follow the ${theme} theme`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await seed(page, { theme, consent: false });
      await page.goto(route);
      const card = page.getByTestId("cookie-consent");
      await expect(card).toBeVisible();
      const cardColour = theme === "dark" ? DARK_CARD : LIGHT_CARD;
      await expect(card).toHaveCSS("background-color", cardColour);
      await expect(card).toHaveCSS("color-scheme", theme);

      // Answer, then reopen it from the footer: the reset card keeps the palette.
      await card.getByRole("button").first().click();
      await expect(card).toHaveCount(0);
      await page.getByTestId("landing-footer").getByText("Cookie settings").click();
      await expect(page.getByTestId("cookie-consent")).toHaveCSS("background-color", cardColour);

      const strip = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const footer = await background(page, '[data-testid="landing-footer"]');
      expect(strip).toBe(footer);
    });
  }
});

test.describe("feature slider progress bar", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const theme of ["light", "dark"] as const) {
    test(`stays visible and static under reduced motion in ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await seed(page, { theme });
      await page.goto("/");
      await page.getByTestId("feature-slider").scrollIntoViewIfNeeded();
      const bar = page.locator('.fs-tab[aria-selected="true"] .fs-tab-progress');
      await expect(bar).toBeVisible();
      await expect(bar).toHaveCSS("transform", "matrix(1, 0, 0, 1, 0, 0)");
      expect(await bar.evaluate((node) => node.getBoundingClientRect().width)).toBeGreaterThan(0);
      expect(
        await bar.evaluate((node) => getComputedStyle(node).animationName),
      ).toBe("none");
    });
  }
});

const rgbChannels = (value: string) => value.match(/[\d.]+/g)!.slice(0, 3).map(Number);
const luminance = ([r, g, b]: number[]) => {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(rgbChannels(a)), luminance(rgbChannels(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

async function colours(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((node) => {
      const style = getComputedStyle(node);
      return { color: style.color, background: style.backgroundColor, ring: style.boxShadow };
    });
}

for (const theme of ["light", "dark"] as const) {
  test.describe(`Home in ${theme}: depth, contrast and payments`, () => {
    test("the hero picture keeps its shadow", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await seed(page, { theme });
      await page.goto("/");
      await expect(page.getByTestId("hero-picture")).not.toHaveCSS("box-shadow", "none");
    });

    test("text, CTA label, chip ring and Powered-by meet contrast", async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await seed(page, { theme });
      await page.goto("/");
      const land = await colours(page, ".landing");
      expect(contrast(land.color, land.background)).toBeGreaterThanOrEqual(4.5);

      const tokens = await page.locator(".landing").first().evaluate((node) => {
        const probe = document.createElement("span");
        node.appendChild(probe);
        const read = (token: string) => {
          probe.style.color = `hsl(var(${token}))`;
          return getComputedStyle(probe).color;
        };
        const result = {
          muted: read("--muted"),
          mutedForeground: read("--muted-foreground"),
          limeTint: read("--landing-lime-tint"),
          primaryInk: read("--primary-ink"),
          card: read("--card"),
        };
        probe.remove();
        return result;
      });
      expect(contrast(tokens.mutedForeground, tokens.muted)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(tokens.primaryInk, tokens.limeTint)).toBeGreaterThanOrEqual(3);

      const cta = await colours(page, '[data-testid="hero-cta"]');
      expect(contrast(cta.color, cta.background)).toBeGreaterThanOrEqual(4.5);

      await page.getByTestId("landing-menu-toggle").click();
      const active = page
        .getByTestId("landing-theme-choice")
        .getByRole("button", { pressed: true });
      const chip = await colours(page, '[data-testid="landing-theme-choice"] [aria-pressed="true"]');
      expect(chip.ring).not.toBe("none");
      await expect(active).toHaveCount(1);

      const powered = await page
        .getByTestId("landing-footer")
        .getByRole("link", { name: /Powered by/ })
        .evaluate((node) => {
          const own = getComputedStyle(node);
          let ancestor: Element | null = node;
          let background = own.backgroundColor;
          while (/rgba\(.*, 0\)|transparent/.test(background) && ancestor?.parentElement) {
            ancestor = ancestor.parentElement;
            background = getComputedStyle(ancestor).backgroundColor;
          }
          return { color: own.color, background };
        });
      expect(contrast(powered.color, powered.background)).toBeGreaterThanOrEqual(4.5);
    });

    test("the Pro plan button follows the payments flag", async ({ page }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await seed(page, { theme });
      await page.goto("/");
      const pro = page.getByTestId("pricing-pro-cta");
      if (payments) await expect(pro).toBeEnabled();
      else await expect(pro).toBeDisabled();
    });
  });
}
