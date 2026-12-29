import { describe, expect, it } from "vitest";
import en from "../en.json";
import ru from "../ru.json";
import uk from "../uk.json";

/** Metrilark sets no cookies, so it must not be listed among the cookie trackers. */
const COOKIE_FREE = {
  en: "cookie-free analytics (Metrilark)",
  ru: "аналитику без cookie (Metrilark)",
  uk: "аналітику без cookie (Metrilark)",
};

describe("cookie banner copy", () => {
  it.each([
    ["en", en],
    ["ru", ru],
    ["uk", uk],
  ] as const)("names every tracker in %s", (language, locale) => {
    const { message, messageNoPayments } = locale.cookieConsent;
    for (const text of [message, messageNoPayments]) {
      expect(text).toContain("(Google Analytics, PostHog)");
      expect(text).toContain(COOKIE_FREE[language]);
      expect(text).toContain("(Sentry)");
    }
  });
});
