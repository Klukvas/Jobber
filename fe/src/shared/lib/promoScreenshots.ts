// Bump after retaking promo screenshots to refresh CDN and browser caches.
const PROMO_SCREENSHOT_VERSION = "20261228";

export function promoScreenshotSrc(filename: string): string {
  return `/screenshots/${filename}?v=${PROMO_SCREENSHOT_VERSION}`;
}

/** The dark-theme twin of a screenshot: `X.png` is served as `X.dark.png`. */
export function promoScreenshotDarkSrc(filename: string): string {
  return promoScreenshotSrc(filename.replace(/\.png$/, ".dark.png"));
}
