import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { usePageJsonLd } from "../usePageJsonLd";

it("keeps equivalent graphs mounted, replaces changed data and removes the script on unmount", () => {
  const id = "compare-page-jsonld";
  const { rerender, unmount } = renderHook(
    (name: string) => usePageJsonLd(id, [{ "@type": "FAQPage", name }]),
    { initialProps: "</script>" },
  );
  const script = document.getElementById(id)!;
  expect(script).toHaveAttribute("type", "application/ld+json");
  expect(script.textContent).not.toContain("</script>");
  rerender("</script>");
  expect(document.getElementById(id)).toBe(script);
  rerender("Updated");
  expect(document.getElementById(id)?.textContent).toContain("Updated");
  unmount();
  expect(document.getElementById(id)).toBeNull();
});

it("leaves a different page's script in place", () => {
  const other = renderHook(() => usePageJsonLd("guide-page-jsonld", []));
  const script = document.getElementById("guide-page-jsonld");
  expect(script).not.toBeNull();
  const current = renderHook(() => usePageJsonLd("compare-page-jsonld", []));
  current.unmount();
  expect(document.getElementById("guide-page-jsonld")).toBe(script);
  other.unmount();
});
