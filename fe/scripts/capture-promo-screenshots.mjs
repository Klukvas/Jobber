#!/usr/bin/env node
// Retakes the product screenshots shown on the public feature pages, in the
// light and the dark theme, from one logged-in session so both sets show the
// same data.
//
// Run against a local stack seeded with `go run ./cmd/seed` (be/), plus three
// cover letters (Backend Engineer — TechNova, Frontend Engineer — PixelCraft
// Studios, Platform Engineer — CloudScale). Never against production.
//
//   PROMO_EMAIL=<seed email> PROMO_PASSWORD=<seed password> \
//   PROMO_BASE_URL=http://localhost:3005 \
//   node scripts/capture-promo-screenshots.mjs
//
// Writes public/screenshots/<name>.png and <name>.dark.png: a 1280×800
// viewport at DPR 2 (2560×1600). Then make the 1280px variants that phones and
// 1x screens get through `srcset` (macOS `sips`, built in):
//
//   cd public/screenshots && for f in *.png; do
//     case "$f" in *@1280.png) continue;; esac
//     sips --resampleWidth 1280 "$f" --out "${f%.png}@1280.png"
//   done
//
// Bump PROMO_SCREENSHOT_VERSION in src/shared/lib/promoScreenshots.ts
// afterwards so caches refresh.
// Uses the Playwright Chromium already installed; set PLAYWRIGHT_BROWSERS_PATH
// if the cached revision differs from the one @playwright/test expects.

import { chromium } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "public/screenshots");
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** The script logs in and drives a real account, so it only ever talks to a local stack. */
function localBaseUrl(raw) {
  const url = new URL(raw);
  const isLocal = LOCAL_HOSTNAMES.has(url.hostname) || url.hostname.endsWith(".localhost");
  if (!isLocal) {
    throw new Error(`PROMO_BASE_URL must be a local host (localhost, 127.0.0.1, ::1, *.localhost), got ${url.hostname}`);
  }
  return url.origin;
}

const BASE_URL = localBaseUrl(process.env.PROMO_BASE_URL ?? "http://localhost:3005");
const VIEWPORT = { width: 1280, height: 800 };
const DEVICE_SCALE_FACTOR = 2;
const THEMES = ["light", "dark"];
const SETTLE_TIMEOUT_MS = 15_000;

// Key names mirror src/: stores/themeStore.ts, shared/lib/consent.ts,
// shared/lib/i18n.ts, features/onboarding/useOnboarding.ts, pages/Jobs.tsx,
// stores/sidebarStore.ts.
function storageFor(theme) {
  return {
    "jobber-theme": JSON.stringify({ state: { theme }, version: 0 }),
    "cookie-consent": JSON.stringify({ choice: "essential", at: "promo-capture" }),
    language: "en",
    "jobber-onboarding-completed": "true",
    "jobber-ext-banner-dismissed": "true",
    "apps-view-mode": "list",
    "jobber-sidebar": JSON.stringify({ state: { isExpanded: true }, version: 0 }),
  };
}

async function clickUntilAscending(page, name) {
  const button = page.getByRole("group", { name: "Sort by:" }).getByRole("button", { name });
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const label = (await button.textContent()) ?? "";
    if (label.includes("ascending")) return;
    await button.click();
    await page.waitForLoadState("networkidle");
  }
  throw new Error(`Could not sort by "${name}" ascending`);
}

const FRAMES = [
  { name: "01_applications_list", path: "/app/jobs?sort=title&dir=asc" },
  {
    name: "04_resumes",
    path: "/app/resumes",
    prepare: async (page) => {
      await page.getByRole("button", { name: "Built", exact: true }).click();
      await clickUntilAscending(page, /^Title/);
    },
  },
  { name: "07_cover_letters", path: "/app/cover-letters" },
  { name: "09_analytics_top", path: "/app/analytics" },
];

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required (see the header of this script)`);
  return value;
}

async function logIn(page, email, password) {
  await page.goto(`${BASE_URL}/login`);
  await page.locator("#login-email").fill(email);
  await page.locator("#login-password").fill(password);
  await page.locator("#login-password").press("Enter");
  await page.waitForURL(/\/app(\/|$)/, { timeout: SETTLE_TIMEOUT_MS });
}

/** Waits until the page shows final content: no requests, fonts, images, skeletons or overlays. */
async function settle(page) {
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(
    () =>
      document.querySelectorAll(".animate-pulse").length === 0 &&
      [...document.images].every((img) => img.complete),
    undefined,
    { timeout: SETTLE_TIMEOUT_MS },
  );
  const overlays = page.locator('[role="dialog"], [role="alertdialog"], [data-sonner-toast]');
  if ((await overlays.count()) > 0) {
    throw new Error(`An overlay is open on ${page.url()}`);
  }
  await page.mouse.move(0, 0);
  // Lets hover and theme transitions finish before the shot.
  await page.waitForTimeout(400);
}

async function captureTheme(browser, theme, credentials) {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: DEVICE_SCALE_FACTOR,
    locale: "en-US",
    colorScheme: theme,
    reducedMotion: "reduce",
  });
  await context.addInitScript((entries) => {
    if (location.origin === "null") return;
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, storageFor(theme));

  const page = await context.newPage();
  try {
    await logIn(page, credentials.email, credentials.password);
    for (const frame of FRAMES) {
      await page.goto(`${BASE_URL}${frame.path}`);
      await settle(page);
      if (frame.prepare) {
        await frame.prepare(page);
        await settle(page);
      }
      const suffix = theme === "dark" ? ".dark" : "";
      const file = path.join(OUT_DIR, `${frame.name}${suffix}.png`);
      await page.screenshot({ path: file, animations: "disabled", caret: "hide" });
      console.log(`saved ${path.relative(ROOT, file)}`);
    }
  } finally {
    await context.close();
  }
}

async function main() {
  const credentials = {
    email: requireEnv("PROMO_EMAIL"),
    password: requireEnv("PROMO_PASSWORD"),
  };
  const browser = await chromium.launch();
  try {
    for (const theme of THEMES) {
      await captureTheme(browser, theme, credentials);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
