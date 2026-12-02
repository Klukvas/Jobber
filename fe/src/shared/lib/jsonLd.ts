const SCHEMA_ORG_CONTEXT = "https://schema.org";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function withoutSchemaOrgContext(node: unknown): unknown {
  if (!isPlainObject(node) || node["@context"] !== SCHEMA_ORG_CONTEXT) return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => key !== "@context"));
}

/**
 * Several nodes go out as one `@graph` document, never as a bare array.
 *
 * A top-level array is valid JSON-LD, but plenty of code that reads it assumes
 * an object and does `data["@context"].toLowerCase()`. A script injected into
 * the landing page in Safari did exactly that (JOBBER-FE-5): our array had no
 * `@context`, the read threw, and the unhandled error landed in Sentry. The
 * `@graph` form means the same to Google and keeps `@context` a string at the
 * top, where those readers look. Only the now-redundant schema.org context is
 * dropped from each node; any other context stays with its node.
 */
function toJsonLdDocument(data: unknown): unknown {
  if (!Array.isArray(data)) return data;
  return { "@context": SCHEMA_ORG_CONTEXT, "@graph": data.map(withoutSchemaOrgContext) };
}

/**
 * Serialisation for structured data that is about to live inside a
 * `<script type="application/ld+json">`.
 *
 * An HTML parser does not parse the contents of a `<script>` — it scans for the
 * first `</script` and ends the element there. So a blog post titled
 * `Why </script> tags break SEO` produced markup whose script closed in the
 * middle of the JSON, and everything after it — the rest of the object, the
 * second `</script>` — was parsed as page content. The prerenderer bakes these
 * elements into the shipped HTML, so that markup is what crawlers and browsers
 * actually receive.
 *
 * `<` is written as its `<` escape, which is the same character to any
 * JSON reader: the document Google parses is byte-for-byte equivalent, and the
 * sequence the HTML parser looks for never appears. Nothing else needs escaping
 * — JSON has no `<` outside string values, and `>` and `&` are only meaningful
 * to the parser after one.
 */
export function serializeJsonLd(data: unknown): string {
  return JSON.stringify(toJsonLdDocument(data)).replace(/</g, "\\u003c");
}
