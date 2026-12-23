import { useTranslation } from "react-i18next";

import { PUBLIC_PLANS } from "../lib/publicPlans";
import {
  CHROME_WEB_STORE_URL,
  MCP_REGISTRY_URL,
  GLAMA_URL,
} from "@/shared/lib/externalLinks";
import { FEATURES } from "@/shared/lib/features";
import { usePageJsonLd } from "@/shared/lib/usePageJsonLd";

const SITE_URL = "https://cursopus.com";
const IN_STOCK = "https://schema.org/InStock";
const OUT_OF_STOCK = "https://schema.org/OutOfStock";

// Visible copy the feature list is derived from, in display order.
const FEATURE_LIST_KEYS = [
  "home.tour.track.title",
  "home.tour.tailor.title",
  "home.tour.tailor.point3",
  "home.tour.write.title",
  "home.tour.prepare.title",
  "home.extras.progress.title",
] as const;

/**
 * Home's WebApplication, WebSite and Organization graph. Built from the active
 * language so the prerendered script and a language switch stay in step with
 * the visible page; the hook replaces the script whenever the graph changes.
 */
export function JsonLd(): null {
  const { t } = useTranslation();
  const { free, pro } = PUBLIC_PLANS;

  usePageJsonLd("jobber-jsonld", [
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "Cursopus",
      url: SITE_URL,
      description: t("home.schema.description"),
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      image: `${SITE_URL}/og-image.png`,
      featureList: FEATURE_LIST_KEYS.map((key) => t(key)),
      offers: [
        {
          "@type": "Offer",
          name: t("home.pricing.free"),
          price: String(free.priceUsd),
          priceCurrency: "USD",
          availability: IN_STOCK,
          description: t("home.schema.freeOffer", { freeCredits: free.credits }),
        },
        {
          "@type": "Offer",
          name: t("home.pricing.pro"),
          price: String(pro.priceUsd),
          priceCurrency: "USD",
          availability: FEATURES.PAYMENTS ? IN_STOCK : OUT_OF_STOCK,
          description: t("home.schema.proOffer", { proCredits: pro.credits }),
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Cursopus",
      url: SITE_URL,
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Cursopus",
      url: SITE_URL,
      logo: `${SITE_URL}/favicon.png`,
      // Official extension and connector listings.
      sameAs: [CHROME_WEB_STORE_URL, MCP_REGISTRY_URL, GLAMA_URL],
    },
  ]);

  return null;
}
