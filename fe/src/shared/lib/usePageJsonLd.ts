import { useEffect } from "react";
import { serializeJsonLd } from "./jsonLd";

export function usePageJsonLd(scriptId: string, data: unknown) {
  const json = serializeJsonLd(data);
  useEffect(() => {
    document.getElementById(scriptId)?.remove();
    const script = document.createElement("script");
    script.id = scriptId;
    script.type = "application/ld+json";
    script.textContent = json;
    document.head.appendChild(script);
    return () => script.remove();
  }, [scriptId, json]);
}
