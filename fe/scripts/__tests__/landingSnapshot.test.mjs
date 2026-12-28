import { describe, expect, it } from "vitest";
import { validateLandingSnapshot } from "../landingSnapshot.mjs";
import { stripRuntimeBodyClasses } from "../shellHtml.mjs";

const panels = [
  [
    "track",
    "Keep track of every application",
    "Save the jobs you apply for and move each one through your own stages.",
    "Board or list view, whichever suits you",
    "Import details from supported job pages with the Chrome extension. Review them before saving.",
    "Notes, a reminder date and the resume you sent",
  ],
  [
    "tailor",
    "Fit your resume to each job before you apply",
    "A match check shows what the job asks for that your resume doesn't show yet. Then AI suggests edits, and you keep or skip each one.",
    "Your original resume stays as it is",
    "Tailored copies are saved in Resumes, linked to the job",
    "Build from a template and download a PDF, or upload yours",
  ],
  [
    "write",
    "Get a cover letter draft for each job",
    "AI drafts a letter from the job description and your resume. You edit it in your own words.",
    "Saved with the job it was written for",
    "Start from a draft, not a blank page",
  ],
  [
    "prepare",
    "Practice before the interview",
    "Likely questions for the job, room for your practice answers and AI feedback on each one.",
    "Likely questions are AI guesses, not the company's own list",
    "Feedback on each practice answer",
  ],
].map(
  ([id, title, description, ...points], index) => `
  <button role="tab" id="tab-${id}" aria-selected="${index === 0}" aria-controls="slide-${id}">${id}</button>
  <div role="tabpanel" id="slide-${id}" aria-labelledby="tab-${id}" ${index ? 'inert aria-hidden="true"' : ""}>
    <div data-testid="feature-copy"><h3>${title}</h3><p>${description}</p>
    <ul>${points.map((point) => `<li>${point}</li>`).join("")}</ul></div>
    <figure><p>${description}</p></figure>
  </div>`,
);

const keys = ["what", "free", "aiMatch", "import", "privacy", "install"];
const faq = `<section id="faq">${keys
  .map(
    (key) => `
  <details data-faq-key="${key}">
    <summary><span data-testid="faq-question">${key}?</span>+</summary>
    <p data-testid="faq-answer">Answer <a>${key}</a></p>
  </details>`,
  )
  .join("")}</section>`;
const faqScript = `<script type="application/ld+json" id="jobber-faq-jsonld">${JSON.stringify({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: keys.map((key) => ({
    "@type": "Question",
    name: key + "?",
    acceptedAnswer: { "@type": "Answer", text: "Answer " + key },
  })),
})}</script>`;

function graph(enabled) {
  return `<script type="application/ld+json" id="jobber-jsonld">
    {"@context":"https://schema.org","@graph":[
      {"@type":"WebApplication","offers":[
        {"@type":"Offer","name":"Free","price":"0","priceCurrency":"USD","availability":"https://schema.org/InStock","description":"30 AI credits once per account. Resource limits apply."},
        {"@type":"Offer","name":"Pro","price":"24","priceCurrency":"USD","availability":"https://schema.org/${enabled ? "InStock" : "OutOfStock"}","description":"Monthly subscription with 500 AI credits per confirmed paid billing period. Unused Pro credits do not roll over. Usage and safety limits apply."}
      ]},{"@type":"WebSite"},{"@type":"Organization"}
    ]}
  </script>`;
}

const legal =
  '<p data-testid="pricing-legal">AI use is subject to credit, input-size and safety spending limits. Requests may stop before all credits are used. Unused Pro credits do not roll over. AI costs vary by action; the exact credit cost is shown before you start. Pro renews monthly until cancelled in Settings &gt; Subscription &gt; Manage Subscription or the Creem customer portal. The final price and any taxes are shown at checkout. A full refund is available on request within 14 days of the initial purchase; mandatory consumer rights are unaffected.</p>';
const included = '<span aria-hidden="true">✓</span><span>Included</span>';
const rows = [
  ["jobs", "Jobs you can track", "25", "100"],
  ["board", "Board, list and your own stages", included, included],
  ["resumes", "Uploaded resumes", "1", "10"],
  ["builders", "Resumes built from templates", "2", "10"],
  ["letters", "Cover letters", "1", "10"],
  [
    "credits",
    "AI credits",
    "30 once per account (about 4 tailoring runs)",
    "500 per confirmed paid billing period (about 70 tailoring runs)",
  ],
  [
    "assistant",
    '<a href="/docs/mcp">Connect an AI assistant (Claude, ChatGPT)</a>',
    "Not included",
    included,
  ],
].map(
  ([id, label, free, pro]) =>
    `<tr data-plan-row="${id}"><th scope="row">${label}</th><td>${free}</td><td>${pro}</td></tr>`,
);

function pricing(enabled, home = true) {
  return `<section id="pricing" aria-labelledby="${home ? "pricing-title" : "pricing-page-title"}">
    <table data-testid="pricing-table">
      <caption>Free and Pro plans compared</caption>
      <thead><tr><td></td>
        <th scope="col">Free $0 forever<button data-testid="pricing-free-cta">Start free</button></th>
        <th scope="col">Pro $24 / month<button data-testid="pricing-pro-cta" ${enabled ? ">Get Pro" : "disabled>Coming soon"}</button></th>
      </tr></thead><tbody>${rows.join("")}</tbody>
    </table>
    <p data-testid="pricing-copy-limit">Saved copies count toward your resume limits. Other AI actions use the same credits.</p>
    <details data-testid="pricing-credits"><summary>How credits work</summary><p>Costs 7, 5, 5, 8, 3, 2</p></details>
    ${legal}<a href="/refund">Refunds</a>
  </section>`;
}

function fixture(home, enabled = false) {
  const title = home
    ? "Tailor Your Resume to Each Job with AI — Cursopus"
    : "Cursopus pricing — Free vs Pro";
  const description = home
    ? "AI suggests resume edits for each job. Compare each with your current text, keep only what you approve, and track applications in one place."
    : "Compare Cursopus Free and Pro for your job search. Track 25 or 100 jobs and get 30 AI credits once per account or 500 per confirmed paid billing period. Pro includes the AI assistant connector for $24/month.";
  const url = home ? "https://cursopus.com" : "https://cursopus.com/pricing";
  const lead = "Free is enough to try it on your first applications. Pro is for an active search.";
  return `<!doctype html><html><head><title>${title}</title><link rel="canonical" href="${url}">
    <meta name="description" content="${description}">
    <meta property="og:url" content="${url}"><meta property="og:type" content="website">
    <meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
    <meta property="og:image" content="https://cursopus.com/og-image.png">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="https://cursopus.com/og-image.png">
    ${home ? graph(enabled) + faqScript : ""}
    </head><body>${
      home
        ? `<h1>Tailor your resume to each job and approve every change yourself</h1>
         <section id="how-it-works">${panels.join("")}<table></table></section>${pricing(enabled)}${faq}`
        : `<main data-testid="pricing-page"><h1 id="pricing-page-title">${title}</h1><p>${lead}</p>${pricing(enabled, false)}</main>`
    }
    </body></html>`;
}

describe("validateLandingSnapshot", () => {
  it.each([false, true])("accepts both complete routes with payments=%s", (paymentsEnabled) => {
    validateLandingSnapshot(fixture(true, paymentsEnabled), "/", { paymentsEnabled });
    validateLandingSnapshot(fixture(false, paymentsEnabled), "/pricing", { paymentsEnabled });
  });

  it.each([
    "<style>/* Apply the landing palette to <body> */</style>",
    `<script>const example = '<body class="landing-page">';</script>`,
    '<!-- <body class="landing-page"> -->',
  ])("cleans the real body after %s without rewriting the example", (example) => {
    const expected = fixture(true).replace("</head><body>", `${example}</head><body class="dark">`);
    const captured = expected
      .replace("<html>", '<html style="--app-top-inset: 56px; --app-bottom-inset: 80px">')
      .replace('<body class="dark">', '<body class="landing-page dark">');
    const cleaned = stripRuntimeBodyClasses(captured);
    expect(cleaned).toBe(expected);
    validateLandingSnapshot(cleaned, "/", { paymentsEnabled: false });
  });

  it.each([
    [
      "og:image",
      "property",
      "https://cursopus.com/og-image.png",
      "/og-image.png",
      "https://cursopus.com/other.png",
    ],
    ["twitter:card", "name", "summary_large_image", "invalid", "summary", "app", "player"],
    [
      "twitter:image",
      "name",
      "https://cursopus.com/og-image.png",
      "http://example.com/image.png",
      "https://example.com/og-image.png",
    ],
  ])("rejects missing, empty or unapproved %s on both routes", (key, attribute, value, ...invalid) => {
    const tag = (content) => `<meta ${attribute}="${key}" content="${content}">`;
    for (const route of ["/", "/pricing"]) {
      const html = fixture(route === "/");
      for (const replacement of ["", tag(""), tag("   "), ...invalid.map(tag)]) {
        const broken = html.replace(tag(value), replacement);
        expect(() => validateLandingSnapshot(broken, route, { paymentsEnabled: false })).toThrow(key);
      }
    }
  });

  it("checks prices and periods across the rendered header blocks", () => {
    const html = fixture(false)
      .replace(
        "Free $0 forever",
        "<div>Free</div><div>$0 <small>forever</small></div><div>No credit card needed</div>",
      )
      .replace(
        "Pro $24 / month",
        "<div>Pro</div><div>$24 <small>/ month</small></div><div>Monthly, cancel anytime</div>",
      );
    const options = { paymentsEnabled: false };
    validateLandingSnapshot(html, "/pricing", options);
    const broken = html.replace("<small>/ month</small>", "");
    expect(() => validateLandingSnapshot(broken, "/pricing", options)).toThrow(
      "Incorrect Pro header",
    );
  });

  it.each([
    ["Free", "$0 forever", "$0"],
    ["Free", "$0 forever", "$0 / month"],
    ["Pro", "$24 / month", "$24 / year"],
    ["Pro", "$24 / month", "$24"],
    ["Pro", "$24 / month", "$24.99 / month"],
    ["Pro", "$24 / month", "$240"],
    ["Pro", "$24 / month", "$240 / month"],
    ["Pro", "$24 / month", "$24 / month extra"],
  ])("rejects the %s header when %s becomes %s on both routes", (plan, before, after) => {
    for (const route of ["/", "/pricing"]) {
      const broken = fixture(route === "/").replace(before, after);
      expect(() => validateLandingSnapshot(broken, route, { paymentsEnabled: false })).toThrow(
        `Incorrect ${plan} header`,
      );
    }
  });

  it.each([
    ["missing panel", panels[1], ""],
    [
      "missing description despite illustration",
      "<p>Likely questions for the job, room for your practice answers and AI feedback on each one.</p>",
      "",
    ],
    ["missing bullet", "<li>Start from a draft, not a blank page</li>", ""],
    ["wrong heading", "Practice before the interview", "Interview"],
    ["duplicate panel", "<body>", '<body><div id="slide-write"></div>'],
    ["duplicate anchor", "<body>", '<body><div id="faq"></div>'],
    ["wrong tab", 'aria-controls="slide-track"', 'aria-controls="slide-write"'],
    ["wrong active panel", 'aria-selected="true"', 'aria-selected="false"'],
    ["missing graph", graph(false), ""],
    ["missing FAQ", faqScript, ""],
    ["duplicate graph", graph(false), graph(false).repeat(2)],
    ["duplicate FAQ", faqScript, faqScript.repeat(2)],
    ["malformed graph", '{"@context"', '{x"@context"'],
    ["malformed FAQ", '"FAQPage"', "broken"],
    ["wrong schema type", "application/ld+json", "text/plain"],
    ["missing node", "WebSite", "WebPage"],
    ["wrong price", '"24"', '"23"'],
    ["wrong availability", "OutOfStock", "InStock"],
    ["FAQ count", '"mainEntity":[', '"mainEntity":[{},'],
    ["FAQ answer", "Answer what", "Different"],
    ["FAQ question", '"what?"', '"Who?"'],
    ["bad metadata", "twitter:title", "twitter:other"],
    ["unresolved key", "Answer <a>", "home.faq.key <a>"],
    ["consent", "<body>", '<body><div data-testid="cookie-consent"></div>'],
    ["runtime class", "<body>", '<body class="landing-page">'],
    ["top inset", "<html>", '<html style="--app-top-inset: 56px">'],
    ["bottom inset", "<html>", '<html style="--app-bottom-inset: 96px">'],
  ])("rejects Home with %s", (_, before, after) => {
    const broken = fixture(true).replace(before, after);
    expect(() => validateLandingSnapshot(broken, "/", { paymentsEnabled: false })).toThrow();
  });

  it.each([
    ["missing wrapper", "pricing-page", "other"],
    ["missing row", rows[1], ""],
    ["wrong allowance", ">25<", ">26<"],
    ["wrong header", 'scope="row"', 'scope="col"'],
    ["fractional Free price", "Free $0 forever", "Free $0.50 forever"],
    ["decimal comma", "Pro $24 / month", "Pro $24,99 / month"],
    ["extra digit", "Free $0 forever", "Free $05 forever"],
    ["wrong cost", "7, 5", "8, 5"],
    ["missing legal", legal, ""],
    ["collapsed legal", legal, `<details>${legal}</details>`],
    ["hidden legal", legal, `<div style="display:none">${legal}</div>`],
    ["modified legal", "14 days", "30 days"],
    ["wrong metadata period", "$24/month", "$24/year"],
    ["metadata as the introduction", "<p>Free is enough to try it on your first applications. Pro is for an active search.</p>", "<p>Compare Cursopus Free and Pro.</p>"],
    ["a section intro under the H1", "<table data-testid", "<h2>Start free</h2><table data-testid"],
    ["an unlabelled section", 'aria-labelledby="pricing-page-title"', ""],
    ["unresolved metadata", "$24/month", "{{price}}/month"],
    ["wrong CTA", "disabled>", ">"],
    ["stale script", "</head>", faqScript + "</head>"],
    ["stale slider", "<body>", '<body><div id="how-it-works"></div>'],
  ])("rejects pricing with %s", (_, before, after) => {
    const broken = fixture(false).replace(before, after);
    expect(() => validateLandingSnapshot(broken, "/pricing", { paymentsEnabled: false })).toThrow();
  });

  it.each([
    "Pricehome.pricing.proNote",
    "Price pricingPage.plan.title",
    "pricingPage.goToApp",
    "Price: pricing.x",
    "home.x",
    "common.save",
    "cookieConsent.banner.title",
    "{{price}}",
  ])("rejects unresolved keys in body copy and metadata: %s", (text) => {
    for (const route of ["/", "/pricing"]) {
      const html = fixture(route === "/");
      const body = html.replace("<body>", `<body><span>Label</span><p>${text}</p>`);
      const meta = html.replace("</head>", `<meta name="extra" content="${text}"></head>`);
      const options = { paymentsEnabled: false };
      expect(() => validateLandingSnapshot(body, route, options)).toThrow(
        "Missing or unresolved copy",
      );
      expect(() => validateLandingSnapshot(meta, route, options)).toThrow("Unresolved metadata");
    }
  });

  it.each([
    ['<button data-testid="pricing-free-cta"', 'aria-label="home.pricing.freeCta"'],
    ["<caption", 'aria-description="Compare {{plans}}"'],
    ['<a href="/refund"', 'title="common.save"'],
    ["<img", 'alt="home.hero.picture.label"'],
    ["<input", 'placeholder="Enter {{name}}"'],
    ["<input", 'aria-valuetext="pricingPage.goToApp"'],
    ["<input", 'value="Start {{plan}}"'],
    ['<meta itemprop="name"', 'content="home.pricing.title"'],
  ])("rejects unresolved copy in %s %s> on both routes", (tag, attribute) => {
    for (const route of ["/", "/pricing"]) {
      const html = fixture(route === "/").replace(
        "<body>",
        '<body><img><input><meta itemprop="name">',
      );
      const broken = html.replace(`${tag}>`, `${tag} ${attribute}>`);
      expect(() => validateLandingSnapshot(broken, route, { paymentsEnabled: false })).toThrow(
        "Unresolved copy",
      );
    }
  });

  it("accepts prose, URLs, email addresses and prices in body copy, attributes and metadata", () => {
    const text =
      "Work from home. Visit https://home.page/pricing.x or www.jobs.example.com for $24.99. " +
      "Email home.team@example.com or hello@support.example.com, e.g. for help.";
    const html = fixture(true)
      .replace("<body>", `<body><p title="${text}" data-id="home.x">Track jobs.</p><p>${text}</p>`)
      .replace("</head>", `<meta name="extra" content="${text}"></head>`);
    validateLandingSnapshot(html, "/", { paymentsEnabled: false });
  });

  it.each([
    ['"@type":"WebApplication"', '"@type":"WebApplication","description":"home.schema.description"'],
    ['"@type":"WebApplication"', '"@type":"WebApplication","featureList":["Track jobs","home.schema.featureTrack"]'],
    ['"@type":"WebApplication"', '"@type":"WebApplication","name":"{{brand}}"'],
    ['"@type":"WebSite"', '"@type":"WebSite","description":"home.schema.site"'],
    ['"@type":"Organization"', '"@type":"Organization","nested":{"items":[{"text":"pricing.free.title"}]}'],
  ])("rejects unresolved keys in any JSON-LD string field: %s", (target, replacement) => {
    const html = fixture(true).replace(target, replacement);
    expect(html).not.toBe(fixture(true));
    expect(() => validateLandingSnapshot(html, "/", { paymentsEnabled: false })).toThrow(
      "Unresolved JSON-LD copy",
    );
  });

  it("rejects an unresolved key in the FAQ JSON-LD", () => {
    const html = fixture(true).replace('"name":"what?"', '"name":"home.faq.what"');
    expect(html).not.toBe(fixture(true));
    expect(() => validateLandingSnapshot(html, "/", { paymentsEnabled: false })).toThrow(
      "Unresolved JSON-LD copy",
    );
  });

  it("accepts a resolved feature list and description in the graph", () => {
    const html = fixture(true).replace(
      '"@type":"WebApplication"',
      '"@type":"WebApplication","description":"Track jobs.","featureList":["Track every application","Cover letters, e.g. drafts"]',
    );
    validateLandingSnapshot(html, "/", { paymentsEnabled: false });
  });

  it("rejects Home captured as pricing", () => {
    expect(() =>
      validateLandingSnapshot(fixture(true), "/pricing", { paymentsEnabled: false }),
    ).toThrow();
  });
});

it("removes measured root insets while preserving other attributes, declarations and descendants", () => {
  const html = `<html lang="en" style='color: red; --app-top-inset: 80px; --app-bottom-inset: 20px; --keep: 1;'><body class="landing-page dark"><div style="--app-top-inset: 1px"></div></body></html>`;
  expect(stripRuntimeBodyClasses(html)).toBe(
    `<html lang="en" style='color: red; --keep: 1;'><body class="dark"><div style="--app-top-inset: 1px"></div></body></html>`,
  );
  expect(
    stripRuntimeBodyClasses('<html style="--app-top-inset: 44px; --app-bottom-inset: 0px;">'),
  ).toBe("<html>");
});
