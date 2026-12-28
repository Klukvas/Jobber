import { JSDOM } from "jsdom";
import en from "../src/shared/locales/en.json" with { type: "json" };
import { RUNTIME_BODY_CLASSES } from "./shellHtml.mjs";

// These English release expectations are independent of the app's locale bundle.
const PRICING_LEAD =
  "Free is enough to try it on your first applications. Pro is for an active search.";
const slides = {
  track: [
    "Keep track of every application",
    "Save the jobs you apply for and move each one through your own stages.",
    "Board or list view, whichever suits you",
    "Import details from supported job pages with the Chrome extension. Review them before saving.",
    "Notes, a reminder date and the resume you sent",
  ],
  tailor: [
    "Fit your resume to each job before you apply",
    "A match check shows what the job asks for that your resume doesn't show yet. Then AI suggests edits, and you keep or skip each one.",
    "Your original resume stays as it is",
    "Tailored copies are saved in Resumes, linked to the job",
    "Build from a template and download a PDF, or upload yours",
  ],
  write: [
    "Get a cover letter draft for each job",
    "AI drafts a letter from the job description and your resume. You edit it in your own words.",
    "Saved with the job it was written for",
    "Start from a draft, not a blank page",
  ],
  prepare: [
    "Practice before the interview",
    "Likely questions for the job, room for your practice answers and AI feedback on each one.",
    "Likely questions are AI guesses, not the company's own list",
    "Feedback on each practice answer",
  ],
};

const priceUsd = { Free: "0", Pro: "24" };

const comparison = [
  ["jobs", "Jobs you can track", "25", "100"],
  ["board", "Board, list and your own stages", "Included", "Included"],
  ["resumes", "Uploaded resumes", "1", "10"],
  ["builders", "Resumes built from templates", "2", "10"],
  ["letters", "Cover letters", "1", "10"],
  [
    "credits",
    "AI credits",
    "30 once per account (about 4 tailoring runs)",
    "500 per confirmed paid billing period (about 70 tailoring runs)",
  ],
  ["assistant", "Connect an AI assistant (Claude, ChatGPT)", "Not included", "Included"],
];

const legal =
  "AI use is subject to credit, input-size and safety spending limits. Requests may stop before all credits are used. Unused Pro credits do not roll over. AI costs vary by action; the exact credit cost is shown before you start. Pro renews monthly until cancelled in Settings > Subscription > Manage Subscription or the Creem customer portal. The final price and any taxes are shown at checkout. A full refund is available on request within 14 days of the initial purchase; mandatory consumer rights are unaffected.";

function check(condition, message) {
  if (!condition) throw new Error(message);
}

function all(root, selector, count) {
  const elements = [...root.querySelectorAll(selector)];
  check(elements.length === count, `Expected ${count} ${selector}, found ${elements.length}`);
  return elements;
}

function one(root, selector) {
  return all(root, selector, 1)[0];
}

function normalize(text) {
  return text.replace(/\s+/g, " ").trim();
}

const namespaces = [...new Set([...Object.keys(en), "home", "pricingPage", "pricing"])].join("|");
// textContent can join a preceding label directly to a nested key.
const rawKey = new RegExp(
  `\\b(?:${namespaces})\\.[A-Za-z]|(?:${namespaces})\\.[A-Za-z]\\w*\\.[A-Za-z]`,
);
const linksAndEmails = /(?:https?:\/\/|\/\/|www\.)[^\s<>"']+|[\w.+%-]+@[\w.-]+/gi;

function hasUnresolvedCopy(text) {
  return text.includes("{{") || rawKey.test(text.replace(linksAndEmails, " "));
}

// Check human-readable attributes, leaving identifiers and ARIA references alone.
const copyAttributes = [
  "abbr",
  "alt",
  "content",
  "download",
  "label",
  "placeholder",
  "summary",
  "title",
  "value",
  "aria-braillelabel",
  "aria-brailleroledescription",
  "aria-description",
  "aria-label",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
];

function validateAttributeCopy(doc) {
  for (const name of copyAttributes) {
    for (const element of doc.querySelectorAll(`[${name}]`)) {
      if (!hasUnresolvedCopy(element.getAttribute(name))) continue;
      if (name === "content" && element.matches("head meta")) {
        throw new Error("Unresolved metadata");
      }
      throw new Error(`Unresolved copy in ${element.nodeName}[${name}]`);
    }
  }
}

function copy(node) {
  const text = normalize(node.textContent);
  check(
    text && !hasUnresolvedCopy(text),
    `Missing or unresolved copy in ${node.nodeName}: ${text.slice(0, 100)}`,
  );
  return text;
}

function labelText(element) {
  const label = element.cloneNode(true);
  for (const decoration of label.querySelectorAll('[aria-hidden="true"]')) decoration.remove();
  return copy(label);
}

function metadata(doc, home) {
  const url = home ? "https://cursopus.com" : "https://cursopus.com/pricing";
  const title = home
    ? "Tailor Your Resume to Each Job with AI — Cursopus"
    : "Cursopus pricing — Free vs Pro";
  const description = home
    ? "AI suggests resume edits for each job. Compare each with your current text, keep only what you approve, and track applications in one place."
    : `Compare Cursopus Free and Pro for your job search. Track 25 or 100 jobs and get 30 AI credits once per account or 500 per confirmed paid billing period. Pro includes the AI assistant connector for $${priceUsd.Pro}/month.`;
  check(one(doc, 'link[rel="canonical"]').getAttribute("href") === url, "Incorrect canonical URL");
  check(copy(one(doc.head, "title")) === title, "Incorrect title");
  for (const [selector, value] of [
    ['name="description"', description],
    ['property="og:title"', title],
    ['property="og:description"', description],
    ['property="og:url"', url],
    ['property="og:type"', "website"],
    ['property="og:image"', "https://cursopus.com/og-image.png"],
    ['name="twitter:card"', "summary_large_image"],
    ['name="twitter:title"', title],
    ['name="twitter:description"', description],
    ['name="twitter:image"', "https://cursopus.com/og-image.png"],
  ]) {
    check(one(doc.head, `meta[${selector}]`).content === value, `Incorrect metadata: ${selector}`);
  }
  const heading = one(doc, "h1");
  if (home) {
    check(
      copy(heading).includes("Tailor your resume to each job and approve every change yourself"),
      "Incorrect hero title",
    );
  } else {
    const page = one(doc, '[data-testid="pricing-page"]');
    check(page.contains(heading) && copy(heading) === title, "Incorrect pricing H1");
    const section = one(page, "#pricing");
    // The page H1 introduces the plans; the section drops its own heading and lead.
    check(
      Boolean(heading.id) &&
        section.getAttribute("aria-labelledby") === heading.id &&
        !section.querySelector("h2"),
      "Duplicate pricing introduction",
    );
    check(copy(one(page, "h1 + p")) === PRICING_LEAD, "Incorrect pricing introduction");
  }
}

function validateSlides(doc) {
  const tour = one(doc, "#how-it-works");
  all(tour, '[role="tab"]', 4);
  all(tour, '[role="tabpanel"]', 4);
  one(tour, '[role="tab"][aria-selected="true"]');
  for (const [id, [title, description, ...points]] of Object.entries(slides)) {
    const tab = one(doc, `#tab-${id}`);
    const panel = one(doc, `#slide-${id}`);
    check(
      tour.contains(tab) &&
        tour.contains(panel) &&
        tab.matches(`[role="tab"][aria-controls="${panel.id}"]`) &&
        panel.matches(`[role="tabpanel"][aria-labelledby="${tab.id}"]`),
      `Invalid tab references: ${id}`,
    );
    const selected = tab.getAttribute("aria-selected") === "true";
    check(
      tab.matches('[aria-selected="true"],[aria-selected="false"]') &&
        !panel.hidden &&
        panel.style.display !== "none" &&
        panel.hasAttribute("inert") === !selected &&
        (panel.getAttribute("aria-hidden") === "true") === !selected,
      `Invalid panel state: ${id}`,
    );
    const content = one(panel, '[data-testid="feature-copy"]');
    check(copy(one(content, "h3")) === title, `Incorrect heading: ${id}`);
    check(copy(one(content, "p")) === description, `Incorrect description: ${id}`);
    all(content, "ul > li", points.length).forEach((item, index) => {
      check(labelText(item) === points[index], `Incorrect bullet ${index + 1}: ${id}`);
    });
  }
}

function schema(doc, id) {
  const script = one(doc, `#${id}`);
  check(script.matches('script[type="application/ld+json"]'), `Invalid script: ${id}`);
  let data;
  try {
    data = JSON.parse(script.textContent);
  } catch (cause) {
    throw new Error(`Malformed JSON-LD: ${id}`, { cause });
  }
  check(data?.["@context"] === "https://schema.org", `Invalid context: ${id}`);
  rejectUnresolvedStrings(data, id);
  return data;
}

// Every JSON-LD string is copy a crawler reads, so one stray key anywhere fails.
function rejectUnresolvedStrings(value, id, path = "$") {
  if (typeof value === "string") {
    check(!hasUnresolvedCopy(value), `Unresolved JSON-LD copy in ${id} at ${path}`);
  } else if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      rejectUnresolvedStrings(child, id, `${path}.${key}`);
    }
  }
}

function validateGraph(doc, paymentsEnabled) {
  const nodes = schema(doc, "jobber-jsonld")["@graph"];
  check(Array.isArray(nodes) && nodes.length === 3, "Expected three graph nodes");
  for (const type of ["WebApplication", "WebSite", "Organization"]) {
    check(
      nodes.some((node) => node?.["@type"] === type),
      `Missing graph node: ${type}`,
    );
  }
  const { offers } = nodes.find((node) => node["@type"] === "WebApplication");
  check(Array.isArray(offers) && offers.length === 2, "Expected two offers");
  for (const [name, available, description] of [
    ["Free", true, "30 AI credits once per account. Resource limits apply."],
    [
      "Pro",
      paymentsEnabled,
      "Monthly subscription with 500 AI credits per confirmed paid billing period. Unused Pro credits do not roll over. Usage and safety limits apply.",
    ],
  ]) {
    const offer = offers.find((item) => item?.name === name);
    check(
      offer?.["@type"] === "Offer" &&
        offer.price === priceUsd[name] &&
        offer.priceCurrency === "USD" &&
        offer.description === description &&
        (available || !offer.url) &&
        offer.availability === `https://schema.org/${available ? "InStock" : "OutOfStock"}`,
      `Invalid ${name} offer`,
    );
  }
}

function validateFaq(doc) {
  const faq = one(doc, "#faq");
  const data = schema(doc, "jobber-faq-jsonld");
  check(
    data["@type"] === "FAQPage" && Array.isArray(data.mainEntity) && data.mainEntity.length === 6,
    "Expected six FAQPage entries",
  );
  const keys = ["what", "free", "aiMatch", "import", "privacy", "install"];
  all(faq, "details", 6).forEach((item, index) => {
    const question = data.mainEntity[index];
    const answer = question?.acceptedAnswer;
    check(
      item.dataset.faqKey === keys[index] &&
        question?.["@type"] === "Question" &&
        answer?.["@type"] === "Answer" &&
        typeof question.name === "string" &&
        typeof answer.text === "string" &&
        normalize(question.name) === copy(one(item, 'summary [data-testid="faq-question"]')) &&
        normalize(answer.text) === copy(one(item, 'p[data-testid="faq-answer"]')),
      `FAQ mismatch: ${keys[index]}`,
    );
  });
}

function validateRows(table) {
  const rows = all(table, "tbody > tr", 7);
  rows.forEach((row, index) => {
    const [id, label, ...values] = comparison[index];
    check(
      row.dataset.planRow === id && copy(one(row, 'th[scope="row"]')) === label,
      `Incorrect row: ${id}`,
    );
    all(row, "td", 2).forEach((cell, column) => {
      check(
        labelText(cell) === values[column],
        `Incorrect ${id} allowance in column ${column + 1}`,
      );
    });
  });
  one(table, '[data-plan-row="assistant"] th a[href="/docs/mcp"]');
}

function validatePlanHeader(header, button, name, period, note) {
  // Adjacent blocks in PlanHeader have no whitespace between them in the snapshot.
  const text = normalize(Array.from(header.childNodes, (node) => node.textContent).join(" "));
  const plan = `${name} $${priceUsd[name]} ${period}`;
  const cta = copy(button);
  check(
    text === `${plan} ${cta}` || text === `${plan} ${note} ${cta}`,
    `Incorrect ${name} header`,
  );
}

function validatePricing(doc, paymentsEnabled) {
  const section = one(doc, "#pricing");
  const table = one(section, "table");
  check(
    table.dataset.testid === "pricing-table" &&
      copy(one(table, "caption")) === "Free and Pro plans compared",
    "Incorrect pricing table",
  );
  const [free, pro] = all(table, 'thead th[scope="col"]', 2);
  const freeButton = one(free, 'button[data-testid="pricing-free-cta"]');
  const proButton = one(pro, 'button[data-testid="pricing-pro-cta"]');
  check(!freeButton.disabled && copy(freeButton) === "Start free", "Incorrect Free CTA");
  check(
    proButton.disabled === !paymentsEnabled &&
      copy(proButton) === (paymentsEnabled ? "Get Pro" : "Coming soon"),
    "Incorrect Pro CTA",
  );
  validatePlanHeader(free, freeButton, "Free", "forever", "No credit card needed");
  validatePlanHeader(pro, proButton, "Pro", "/ month", "Monthly, cancel anytime");
  validateRows(table);
  const details = one(section, 'details[data-testid="pricing-credits"]');
  check(copy(one(details, "summary")) === "How credits work", "Missing credit disclosure");
  check(copy(one(details, "p")).match(/\d+/g)?.join() === "7,5,5,8,3,2", "Incorrect action costs");
  const note = one(section, '[data-testid="pricing-copy-limit"]');
  const terms = one(section, 'p[data-testid="pricing-legal"]');
  for (const element of [note, terms]) {
    check(
      !element.closest(
        'details,[hidden],[aria-hidden="true"],.hidden,.sr-only,.invisible,.opacity-0,.truncate',
      ),
      "Hidden pricing disclosure",
    );
    for (let parent = element; parent; parent = parent.parentElement) {
      const { display, visibility, opacity } = parent.style;
      check(
        display !== "none" && visibility !== "hidden" && opacity !== "0",
        "Hidden pricing disclosure",
      );
    }
  }
  check(
    copy(note) ===
      "Saved copies count toward your resume limits. Other AI actions use the same credits.",
    "Incorrect copy limit",
  );
  check(terms.textContent === legal, "Incorrect pricing legal text");
  one(section, '[data-testid="pricing-legal"] + a[href="/refund"]');
}

/**
 * @param {string} html
 * @param {"/" | "/pricing"} route
 * @param {{ paymentsEnabled: boolean }} options
 */
export function validateLandingSnapshot(html, route, { paymentsEnabled }) {
  const { window } = new JSDOM(html);
  try {
    const doc = window.document;
    check(
      !RUNTIME_BODY_CLASSES.some((name) => doc.body.classList.contains(name)),
      "Runtime body class",
    );
    for (const edge of ["top", "bottom"]) {
      check(
        !doc.documentElement.style.getPropertyValue(`--app-${edge}-inset`),
        `Runtime ${edge} inset`,
      );
    }
    all(doc, '[data-testid="cookie-consent"]', 0);
    // Keep adjacent elements separate so "Work from home." + "Visit" isn't a key.
    const bodyText = doc.createTreeWalker(doc.body, window.NodeFilter.SHOW_TEXT);
    while (bodyText.nextNode()) {
      if (bodyText.currentNode.data.trim()) copy(bodyText.currentNode);
    }
    validateAttributeCopy(doc);
    metadata(doc, route === "/");
    validatePricing(doc, paymentsEnabled);
    if (route === "/") {
      validateSlides(doc);
      all(doc, 'script[type="application/ld+json"]', 2);
      validateGraph(doc, paymentsEnabled);
      validateFaq(doc);
    } else {
      all(
        doc,
        '#jobber-jsonld, #jobber-faq-jsonld, #how-it-works, [data-testid="feature-slider"]',
        0,
      );
    }
  } finally {
    window.close();
  }
}
