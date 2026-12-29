// Light/dark themes on the public landing scope: Home and the /login route
// (Home with the auth dialog over it), then every other public route on the
// shared shell (plan §5.3 matrix, blog dark sweep).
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
  "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com https://www.googletagmanager.com https://in.metrilark.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com; connect-src 'self' https://nbg1.your-objectstorage.com https://o4511050131505152.ingest.de.sentry.io https://cloudflareinsights.com https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://eu.i.posthog.com https://in.metrilark.com; form-action 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";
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

// ---------- Stage 2: every public route on the shared shell ----------
//
// Plan §5.3. The full matrix runs on the sample routes; the remaining routes
// get light and dark at 390 and 1440 in en. Every prerendered /blog/* post is
// swept in dark at 390.

/** Full-matrix sample. A post with a table and blockquote, and a Russian post. */
const SAMPLE_ROUTES = [
  "/pricing",
  "/features/applications",
  "/features/resume-tailoring",
  "/blog",
  "/blog/follow-up-job-application",
  "/blog/ai-instrumenty-2026",
  "/compare",
  "/compare/huntr-alternative",
  "/guides/tailor-resume-with-claude",
  "/docs/mcp",
  "/privacy",
  "/nonexistent-xyz",
] as const;
const OTHER_ROUTES = [
  "/features/cover-letters",
  "/features/resume-builder",
  "/compare/teal-alternative",
  "/terms",
  "/refund",
] as const;
const WIDTHS = [320, 390, 768, 1440] as const;
const THEMES = ["light", "dark"] as const;
/**
 * The prerendered file itself. `vite preview` answers a path without a trailing
 * slash (and any unknown path) with the Home snapshot, where nginx serves
 * `<route>/index.html`, so the JS-blocked tests ask for the file directly.
 */
const snapshotPath = (route: string) =>
  route === "/nonexistent-xyz" ? "/404.html" : `${route}/index.html`;

/**
 * Background actually painted behind a node: translucent layers up the tree
 * are composited over the first opaque one, so contrast is never measured
 * against a see-through colour.
 */
async function effectiveColours(page: Page, selector: string) {
  return page
    .locator(selector)
    .first()
    .evaluate((node) => {
      const layers: number[][] = [];
      for (let ancestor: Element | null = node; ancestor; ancestor = ancestor.parentElement) {
        const [r, g, b, a = 1] = (
          getComputedStyle(ancestor).backgroundColor.match(/[\d.]+/g) ?? []
        ).map(Number);
        if (a > 0) layers.push([r, g, b, a]);
        if (a >= 1) break;
      }
      // Nothing opaque up the tree: the canvas is white.
      let [red, green, blue] = [255, 255, 255];
      for (const [r, g, b, a] of layers.reverse()) {
        red = r * a + red * (1 - a);
        green = g * a + green * (1 - a);
        blue = b * a + blue * (1 - a);
      }
      return { color: getComputedStyle(node).color, background: `rgb(${red}, ${green}, ${blue})` };
    });
}

/** A route-specific marker of the snapshot, so a missing one that fell back to Home fails. */
async function expectOwnSnapshot(page: Page, route: string) {
  if (route === "/nonexistent-xyz") {
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
    return;
  }
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    new RegExp(`${route.replace(/[/-]/g, "\\$&")}$`),
  );
}

const noHorizontalOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

/** Every visible control in the chrome and the CTAs; inline prose links are exempt (WCAG 2.5.8). */
async function expectTargets(page: Page, width: number) {
  if (width < 768) await page.getByTestId("landing-menu-toggle").click();
  const visible = "a:visible, button:visible";
  const targets = page
    .getByTestId("landing-nav")
    .locator(visible)
    .or(page.locator("#home-mobile-menu").locator(visible))
    .or(page.getByTestId("landing-footer").locator(visible))
    .or(page.getByTestId("cookie-consent").locator(visible))
    .or(page.locator('main button:visible, main a[class*="min-h-[50px]"]:visible'));
  for (const target of await targets.all()) {
    const { w, h, label } = await target.evaluate((node) => {
      const rect = node.getBoundingClientRect();
      return {
        w: rect.width,
        h: rect.height,
        label: node.getAttribute("aria-label") || node.textContent?.trim() || node.tagName,
      };
    });
    expect(w, `${label} width`).toBeGreaterThanOrEqual(MIN_TARGET - 0.5);
    expect(h, `${label} height`).toBeGreaterThanOrEqual(MIN_TARGET - 0.5);
  }
  if (width < 768) await page.getByTestId("landing-menu-toggle").click();
}

for (const route of SAMPLE_ROUTES) {
  test.describe(`public shell on ${route}`, () => {
    test("paints the stored dark theme before any script loads", async ({ page }) => {
      await seed(page, { theme: "dark" });
      await page.route("**/assets/*.js", (request) => request.abort());
      await page.goto(snapshotPath(route));
      await expectOwnSnapshot(page, route);
      await expect(page.locator("html")).toHaveClass(/dark/);
      expect(await background(page, ".landing")).toBe(DARK_BACKGROUND);
    });

    test("a first visit with nothing stored paints light", async ({ page }) => {
      await seed(page);
      await page.route("**/assets/*.js", (request) => request.abort());
      await page.goto(snapshotPath(route));
      await expectOwnSnapshot(page, route);
      await expect(page.locator("html")).toHaveClass(/light/);
      await expect(page.locator(".landing").first()).toHaveCSS("color-scheme", "light");
    });

    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        test(`${theme} at ${width}px: fits, reads and has 44px targets`, async ({ page }) => {
          await page.setViewportSize({ width, height: 900 });
          await seed(page, { theme, consent: false });
          await page.goto(route);
          await expect(page.getByTestId("landing-footer")).toBeVisible();
          await expect(page.locator(".landing").first()).toHaveCSS("color-scheme", theme);
          await page.evaluate(async () => {
            await document.fonts.ready;
          });
          expect(await noHorizontalOverflow(page)).toBe(true);
          for (const selector of ["main h1", "main p"]) {
            const { color, background } = await effectiveColours(page, selector);
            expect(contrast(color, background), selector).toBeGreaterThanOrEqual(4.5);
          }
          if (width < 1440) await expectTargets(page, width);
        });
      }
    }

    for (const language of ["ru", "uk"]) {
      for (const width of [320, 768]) {
        test(`${language} at ${width}px in dark: no overflow or clipped headings`, async ({
          page,
        }) => {
          await page.setViewportSize({ width, height: 900 });
          await seed(page, { theme: "dark", language });
          await page.goto(route);
          // Blog posts and English-only pages set <html lang> to their own text,
          // so the interface language is read from the chrome wrapper.
          await expect(page.locator('div.contents:has([data-testid="landing-nav"])')).toHaveAttribute(
            "lang",
            new RegExp(`^${language}`),
          );
          const features = await page
            .getByTestId("landing-nav")
            .locator('a[href$="#how-it-works"]')
            .first()
            .textContent();
          expect(features?.trim()).not.toBe("Features");
          await page.evaluate(async () => {
            await document.fonts.ready;
          });
          expect(await noHorizontalOverflow(page)).toBe(true);
          const row = page.locator('[data-testid="landing-nav"] > div').first();
          expect(await row.evaluate((node) => node.scrollWidth <= node.clientWidth)).toBe(true);
          const clipped = await page
            .locator("main h1, main h2, main h3, header a, header button")
            .evaluateAll((nodes) =>
              nodes
                .filter((node) => node.clientWidth && node.scrollWidth > node.clientWidth + 1)
                .map((node) => node.textContent),
            );
          expect(clipped).toEqual([]);
        });
      }
    }
  });
}

for (const route of OTHER_ROUTES) {
  for (const theme of THEMES) {
    for (const width of [390, 1440]) {
      test(`${route} in ${theme} at ${width}px fits and follows the theme`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await seed(page, { theme });
        await page.goto(route);
        await expect(page.getByTestId("landing-footer")).toBeVisible();
        await expect(page.locator(".landing").first()).toHaveCSS("color-scheme", theme);
        expect(await noHorizontalOverflow(page)).toBe(true);
        const { color, background } = await effectiveColours(page, "main h1");
        expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }
}

test.describe("theme controls on the shell", () => {
  test("the desktop toggle on /pricing flips, persists and keeps focus", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page);
    await page.goto("/pricing");
    const toggle = page.getByTestId("landing-theme-toggle");
    await toggle.click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.getByTestId("pricing-page")).toHaveCSS("color-scheme", "dark");
    await expect(toggle).toBeFocused();
    await page.reload();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await storedTheme(page)).toBe("dark");
  });

  test("the mobile menu choice on a post flips the theme", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page);
    await page.goto("/blog/follow-up-job-application");
    await page.getByTestId("landing-menu-toggle").click();
    await page.getByRole("group", { name: "Theme" }).getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);
    expect(await background(page, ".landing")).toBe(DARK_BACKGROUND);
  });

  test("navbar anchors stay in-page only where the page declares them", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page);
    const hrefs = async () =>
      page
        .getByTestId("landing-nav")
        .locator("nav a")
        .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
    await page.goto("/pricing");
    expect(await hrefs()).toEqual(["/#how-it-works", "/pricing#pricing", "/#faq"]);
    await page.goto("/features/applications");
    expect(await hrefs()).toEqual(["/#how-it-works", "/#pricing", "/#faq"]);
  });

  test("a focused CTA's ring offset takes the dark page colour, not white", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page, { theme: "dark" });
    await page.goto("/pricing");
    const cta = page.getByTestId("pricing-free-cta");
    await cta.focus();
    expect(await cta.evaluate((node) => node.matches(":focus-visible"))).toBe(true);
    const ring = await cta.evaluate((node) => getComputedStyle(node).boxShadow);
    expect(ring).not.toContain("rgb(255, 255, 255)");
    expect(ring).toContain(DARK_BACKGROUND);
  });
});

for (const theme of THEMES) {
  test(`/pricing in ${theme}: the Pro plan button follows the payments flag`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await seed(page, { theme });
    await page.goto("/pricing");
    const pro = page.getByTestId("pricing-pro-cta");
    if (payments) await expect(pro).toBeEnabled();
    else await expect(pro).toBeDisabled();
    await expect(page.locator("#pricing tbody > tr")).toHaveCount(7);
    const label = await effectiveColours(page, '[data-testid="pricing-pro-cta"]');
    expect(contrast(label.color, label.background)).toBeGreaterThanOrEqual(payments ? 4.5 : 1);
  });
}

for (const route of [
  "/pricing",
  "/features/applications",
  "/blog/follow-up-job-application",
  "/privacy",
]) {
  for (const theme of THEMES) {
    for (const width of [390, 768]) {
      test(`consent on ${route} follows ${theme} at ${width}px, fresh and after a reset`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await seed(page, { theme, consent: false });
        await page.goto(route);
        const card = page.getByTestId("cookie-consent");
        const cardColour = theme === "dark" ? DARK_CARD : LIGHT_CARD;
        await expect(card).toHaveCSS("background-color", cardColour);
        await expect(card).not.toHaveCSS("box-shadow", "none");
        const outline = await card
          .getByRole("button", { name: "Essential only" })
          .evaluate((node) => getComputedStyle(node).borderTopColor);
        expect(contrast(outline, cardColour)).toBeGreaterThanOrEqual(3);
        await card.getByRole("button").first().click();
        await expect(card).toHaveCount(0);
        await page.getByTestId("landing-footer").getByText("Cookie settings").click();
        await expect(card).toHaveCSS("background-color", cardColour);
        const strip = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
        expect(strip).toBe(await background(page, '[data-testid="landing-footer"]'));
      });
    }
  }
}

for (const route of ["/docs/mcp", "/guides/tailor-resume-with-claude"]) {
  for (const theme of THEMES) {
    for (const width of [320, 390]) {
      test(`code on ${route} in ${theme} at ${width}px is bounded and stands off the page`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await seed(page, { theme });
        await page.goto(route);
        const blocks = page.locator("main pre");
        await expect(blocks.first()).toBeVisible();
        expect(await noHorizontalOverflow(page)).toBe(true);
        const pageColour = await background(page, ".landing");
        for (const block of await blocks.all()) {
          const style = await block.evaluate((node) => {
            const own = getComputedStyle(node);
            const rect = node.getBoundingClientRect();
            return {
              right: rect.right,
              overflowX: own.overflowX,
              color: own.color,
              surface: own.backgroundColor,
              border: own.borderTopColor,
            };
          });
          expect(style.right).toBeLessThanOrEqual(width);
          expect(style.overflowX).toBe("auto");
          expect(contrast(style.color, style.surface)).toBeGreaterThanOrEqual(4.5);
          expect(contrast(style.surface, pageColour)).toBeGreaterThanOrEqual(1.2);
          expect(contrast(style.border, pageColour)).toBeGreaterThanOrEqual(3);
        }
      });
    }
  }
}

test("every prerendered post reads in dark at 390px", async ({ page, request }) => {
  test.setTimeout(240_000);
  const sitemap = await (await request.get("/sitemap.xml")).text();
  const posts = [...sitemap.matchAll(/<loc>[^<]*?(\/blog\/[^<]+)<\/loc>/g)].map(([, path]) => path);
  expect(posts.length).toBeGreaterThan(10);
  await page.setViewportSize({ width: 390, height: 844 });
  await seed(page, { theme: "dark" });
  for (const post of new Set(posts)) {
    await page.goto(post);
    await expect(page.locator("main article").first(), post).toBeVisible();
    expect.soft(await noHorizontalOverflow(page), `${post} overflow`).toBe(true);
    const readings = await page.locator("main article").first().evaluate((article) => {
      const opaque = (node: Element | null): string => {
        while (node) {
          const own = getComputedStyle(node).backgroundColor;
          if (!/rgba\(.*, 0\)$|transparent/.test(own)) return own;
          node = node.parentElement;
        }
        return "rgb(0, 0, 0)";
      };
      return [...article.querySelectorAll("pre, code, th, td, blockquote p")].map((node) => ({
        tag: node.tagName,
        color: getComputedStyle(node).color,
        background: opaque(node),
        boundary:
          node.tagName === "PRE"
            ? getComputedStyle(node).borderTopColor
            : node.tagName === "P"
              ? getComputedStyle(node.parentElement!).borderLeftColor
              : null,
        page: opaque(article),
      }));
    });
    for (const { tag, color, background, boundary, page: behind } of readings) {
      expect.soft(contrast(color, background), `${post} ${tag} text`).toBeGreaterThanOrEqual(4.5);
      if (boundary) {
        expect.soft(contrast(boundary, behind), `${post} ${tag} boundary`).toBeGreaterThanOrEqual(3);
      }
    }
  }
});

for (const theme of THEMES) {
  test(`task lists in a post show one marker and a visible box in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seed(page, { theme });
    await page.goto("/blog/tell-me-about-yourself");
    const item = page.locator("main article li:has(> input[type=checkbox])").first();
    await expect(item).toBeVisible();
    await expect(item).toHaveCSS("list-style-type", "none");
    const box = await item.locator("input").evaluate((node) => getComputedStyle(node).borderTopColor);
    expect(contrast(box, await background(page, ".landing"))).toBeGreaterThanOrEqual(3);
  });
}
