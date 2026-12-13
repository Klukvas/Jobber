import { useEffect } from "react";
import { GLAMA_URL, MCP_REGISTRY_URL } from "@/shared/lib/externalLinks";
import { serializeJsonLd } from "@/shared/lib/jsonLd";

const SCRIPT_ID = "cursopus-mcp-jsonld";
const SITE_URL = "https://cursopus.com";

export function McpConnectorJsonLd() {
  useEffect(() => {
    const script = document.getElementById(SCRIPT_ID) ?? document.createElement("script");
    script.id = SCRIPT_ID;
    script.setAttribute("type", "application/ld+json");
    script.textContent = serializeJsonLd({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Cursopus MCP connector",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      url: `${SITE_URL}/docs/mcp`,
      installUrl: `${SITE_URL}/api/mcp`,
      offers: { "@type": "Offer", name: "Pro", price: "24", priceCurrency: "USD" },
      sameAs: [MCP_REGISTRY_URL, GLAMA_URL],
      publisher: { "@type": "Organization", name: "Cursopus", url: SITE_URL },
    });
    document.head.appendChild(script);
    return () => script.remove();
  }, []);
  return null;
}
