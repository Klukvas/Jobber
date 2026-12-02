import { describe, it, expect } from "vitest";

import { serializeJsonLd } from "../jsonLd";

/**
 * The prerenderer bakes these `<script type="application/ld+json">` elements
 * into the HTML it ships, so whatever they contain is what a crawler parses.
 * An HTML parser ends a `<script>` at the first `</script`, wherever it falls —
 * including the middle of a JSON string.
 */
describe("serializeJsonLd", () => {
  it("never emits a sequence that closes the script element", () => {
    const serialized = serializeJsonLd({
      headline: "Why </script> tags break SEO",
    });

    expect(serialized).not.toContain("</script");
    expect(serialized).not.toContain("<");
  });

  it("keeps the data byte-for-byte the same to a JSON reader", () => {
    const post = {
      headline: 'Why </script><img src=x onerror="alert(1)"> breaks SEO',
      description: "Angle brackets < and > in prose",
      tags: ["<b>", "seo"],
    };

    expect(JSON.parse(serializeJsonLd(post))).toEqual(post);
  });

  it("leaves structured data without any markup untouched", () => {
    const plain = { "@type": "BlogPosting", headline: "Ten resume tips" };

    expect(serializeJsonLd(plain)).toBe(JSON.stringify(plain));
  });

  // JOBBER-FE-5: a script injected in Safari evaluated
  // `data["@context"].toLowerCase()` against our landing-page block, which was
  // a bare array with no top-level `@context`.
  it("emits several nodes as one @graph document with a string @context", () => {
    const parsed = JSON.parse(
      serializeJsonLd([
        { "@context": "https://schema.org", "@type": "WebSite", name: "Cursopus" },
        { "@context": "https://schema.org", "@type": "Organization", name: "Cursopus" },
      ]),
    );

    expect(Array.isArray(parsed)).toBe(false);
    expect(parsed["@context"].toLowerCase()).toBe("https://schema.org");
    expect(parsed["@graph"]).toEqual([
      { "@type": "WebSite", name: "Cursopus" },
      { "@type": "Organization", name: "Cursopus" },
    ]);
  });

  it("keeps a node's own context when it is not schema.org", () => {
    const custom = { "@context": "https://example.org/vocab", "@type": "Thing" };

    const parsed = JSON.parse(serializeJsonLd([custom]));

    expect(parsed["@graph"]).toEqual([custom]);
  });
});
