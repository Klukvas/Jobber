import { test as setup } from "@playwright/test";
import { config } from "dotenv";
import { fileURLToPath } from "url";
import path from "path";
import { STORAGE_STATE } from "./constants";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
config({ path: path.resolve(__dirname, "../.env.test") });

const EMAIL = process.env.PLAYWRIGHT_EMAIL ?? "seed@jobber.dev";
const PASSWORD = process.env.PLAYWRIGHT_PASSWORD ?? "password123";

setup("authenticate", async ({ page }) => {
  // Dismiss the cookie banner for the whole suite: the choice lands in
  // localStorage and is captured into the shared storage state.
  await page.addInitScript(() => {
    try {
      localStorage.setItem(
        "cookie-consent",
        JSON.stringify({ choice: "essential", at: "e2e" }),
      );
    } catch {
      // Ignore — tests will see the banner, but still run.
    }
  });

  await page.goto("/login");

  await page.locator("#login-email").fill(EMAIL);
  await page.locator("#login-password").fill(PASSWORD);
  // Scope to the login dialog: the navbar also has a "Log in" button, so an
  // unscoped role locator matches two elements (strict-mode violation).
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /log\s*in|sign\s*in|вход|увійти/i })
    .click();

  // Wait for redirect to app after successful login
  await page.waitForURL("/app/**", { timeout: 15_000 });

  await page.context().storageState({ path: STORAGE_STATE });
});
