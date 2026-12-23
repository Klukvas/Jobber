import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { FooterSection } from "../FooterSection";
import { FooterCtaSection } from "../FooterCtaSection";
import { AiLimitsSection } from "../AiLimitsSection";
import { HeroPicture } from "../HeroPicture";
import {
  CHROME_WEB_STORE_URL,
  MCP_REGISTRY_URL,
  GLAMA_URL,
} from "@/shared/lib/externalLinks";
import { JsonLd } from "../JsonLd";
import { CONSENT_RESET_EVENT } from "@/shared/lib/consent";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
}));

// className is forwarded: the footer's tap-target sizing lives on it, and a
// mock that swallowed it would make those assertions vacuous.
vi.mock("react-router-dom", () => ({
  Link: ({
    children,
    to,
    className,
  }: {
    children: React.ReactNode;
    to: string;
    className?: string;
  }) => (
    <a href={to} className={className}>
      {children}
    </a>
  ),
}));

// ---------- FooterSection ----------
describe("FooterSection", () => {
  it("renders brand name", () => {
    render(<FooterSection />);
    expect(screen.getByText("Cursopus")).toBeInTheDocument();
  });

  it("links to every marketing destination in its navigation", () => {
    render(<FooterSection />);
    const nav = screen.getByRole("navigation");
    for (const [label, href] of [
      ["home.footer.featureResumeTailoring", "/features/resume-tailoring"],
      ["home.footer.featureApplications", "/features/applications"],
      ["home.footer.featureResumeBuilder", "/features/resume-builder"],
      ["home.footer.featureCoverLetters", "/features/cover-letters"],
      ["home.footer.pricing", "/pricing"],
      ["home.footer.compareAll", "/compare"],
      ["home.footer.compareHuntr", "/compare/huntr-alternative"],
      ["home.footer.compareTeal", "/compare/teal-alternative"],
      ["home.footer.guideClaude", "/guides/tailor-resume-with-claude"],
      ["home.footer.mcpConnector", "/docs/mcp"],
      ["blog.title", "/blog"],
      ["home.footer.chromeExtension", CHROME_WEB_STORE_URL],
    ]) {
      const link = screen.getByRole("link", { name: label });
      expect(nav).toContainElement(link);
      expect(link).toHaveAttribute("href", href);
    }
  });

  it("renders footer links", () => {
    render(<FooterSection />);
    expect(screen.getByText("home.footer.privacy")).toBeInTheDocument();
    expect(screen.getByText("home.footer.terms")).toBeInTheDocument();
    expect(screen.getByText("home.footer.refund")).toBeInTheDocument();
  });

  it("renders copyright", () => {
    render(<FooterSection />);
    expect(screen.getByText(/home\.footer\.copyright/)).toBeInTheDocument();
  });

  it("links to correct pages", () => {
    render(<FooterSection />);
    expect(
      screen.getByText("home.footer.privacy").closest("a"),
    ).toHaveAttribute("href", "/privacy");
    expect(screen.getByText("home.footer.terms").closest("a")).toHaveAttribute(
      "href",
      "/terms",
    );
    expect(screen.getByText("home.footer.refund").closest("a")).toHaveAttribute(
      "href",
      "/refund",
    );
  });

  it("carries the FluxLab attribution as a safe external link", () => {
    render(<FooterSection />);
    const link = screen.getByText("Powered by FluxLab").closest("a");

    expect(link).toHaveAttribute("href", "https://flux-lab.dev/en");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link?.getAttribute("rel")).toContain("noopener");
    expect(link?.getAttribute("rel")).toContain("noreferrer");
  });

  // The FAQ lives at /#faq on the landing page; the footer is one of the two
  // places that makes it findable without scrolling the whole page.
  it("links to the FAQ anchor", () => {
    render(<FooterSection />);
    expect(screen.getByText("home.nav.faq").closest("a")).toHaveAttribute(
      "href",
      "/#faq",
    );
  });

  /**
   * 13px text with no padding is an 18px tap target, well under the 44px WCAG
   * 2.5.5 asks for — and these sit directly above the consent banner, where a
   * mis-tap is easiest.
   */
  it.each([
    "home.nav.faq",
    "home.footer.privacy",
    "home.footer.terms",
    "home.footer.refund",
    "cookieConsent.settings",
  ])("gives %s a 44px minimum on phones", (label) => {
    render(<FooterSection />);

    expect(screen.getByText(label).className).toContain("min-h-11");
  });

  it("drops back to plain inline text from sm up", () => {
    render(<FooterSection />);

    expect(screen.getByText("home.footer.privacy").className).toContain(
      "sm:min-h-0",
    );
  });

  /**
   * Height alone was not enough. The earlier pass gave these links `min-h-11`
   * and left the width at whatever the word happened to be: "FAQ" measured
   * 24x44 and "Terms" 36x44, both short in the axis nobody checked.
   */
  it.each([
    "home.nav.faq",
    "home.footer.privacy",
    "home.footer.terms",
    "home.footer.refund",
    "cookieConsent.settings",
  ])("gives %s 44px of width as well as height on phones", (label) => {
    render(<FooterSection />);
    const link = screen.getByText(label);

    expect(link.className).toContain("min-w-11");
    expect(link.className).toContain("justify-center");
    expect(link.className).toContain("sm:min-w-0");
  });

  // 119x20 as measured: wide enough already, half the height a thumb needs.
  it("gives the FluxLab attribution a 44px minimum on phones", () => {
    render(<FooterSection />);
    const link = screen.getByText("Powered by FluxLab");

    expect(link.className).toContain("min-h-11");
    expect(link.className).toContain("sm:min-h-0");
  });

  // A tighter horizontal gap below `sm` is what keeps five 44px rows wrapping
  // inside a 375px viewport instead of overflowing it.
  it("tightens the row gap on the narrowest screens", () => {
    render(<FooterSection />);
    const row = screen.getByText("home.footer.privacy").parentElement;

    expect(row?.className).toContain("gap-x-4");
    expect(row?.className).toContain("sm:gap-x-5");
  });
});

// ---------- Landing footer ----------
describe("FooterSection (landing variant)", () => {
  it("keeps the marketing, guide and comparison destinations", () => {
    render(<FooterSection variant="landing" />);
    const footer = screen.getByTestId("landing-footer");
    for (const [label, href] of [
      ["home.footer.landingResumeTailoring", "/features/resume-tailoring"],
      ["home.footer.landingApplications", "/features/applications"],
      ["home.footer.landingResumeBuilder", "/features/resume-builder"],
      ["home.footer.landingCoverLetters", "/features/cover-letters"],
      ["home.footer.compareAll", "/compare"],
      ["home.footer.compareHuntr", "/compare/huntr-alternative"],
      ["home.footer.compareTeal", "/compare/teal-alternative"],
      ["home.footer.guideClaude", "/guides/tailor-resume-with-claude"],
      ["home.footer.assistant", "/docs/mcp"],
      ["blog.title", "/blog"],
      ["home.footer.chromeExtension", CHROME_WEB_STORE_URL],
      ["home.footer.privacy", "/privacy"],
      ["home.footer.terms", "/terms"],
      ["home.footer.refund", "/refund"],
    ]) {
      const link = screen.getByRole("link", { name: label });
      expect(footer).toContainElement(link);
      expect(link).toHaveAttribute("href", href);
    }
  });

  it("links Pricing both to the Home section and to the standalone page", () => {
    render(<FooterSection variant="landing" />);
    const hrefs = screen
      .getAllByRole("link", { name: "home.footer.pricing" })
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual(expect.arrayContaining(["/#pricing", "/pricing"]));
  });

  it("links the FAQ anchor and the support address", () => {
    render(<FooterSection variant="landing" />);
    expect(screen.getByRole("link", { name: "home.nav.faq" })).toHaveAttribute(
      "href",
      "/#faq",
    );
    expect(
      screen.getByRole("link", { name: /@/ }).getAttribute("href"),
    ).toMatch(/^mailto:/);
  });

  it("uses the landing copyright without the engineer-specific line", () => {
    render(<FooterSection variant="landing" />);
    expect(
      screen.getByText("home.footer.landingCopyright"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/home\.footer\.copyright/)).toBeNull();
  });

  it("carries the FluxLab attribution as a safe external link", () => {
    render(<FooterSection variant="landing" />);
    const link = screen.getByText("Powered by FluxLab").closest("a");
    expect(link).toHaveAttribute("href", "https://flux-lab.dev/en");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link?.getAttribute("rel")).toContain("noopener");
  });

  it("re-opens consent from the cookie settings button", () => {
    const reopened = vi.fn();
    window.addEventListener(CONSENT_RESET_EVENT, reopened);
    render(<FooterSection variant="landing" />);
    fireEvent.click(
      screen.getByRole("button", { name: "cookieConsent.settings" }),
    );
    window.removeEventListener(CONSENT_RESET_EVENT, reopened);
    expect(reopened).toHaveBeenCalledOnce();
  });

  it("keeps a 44px minimum in both axes until lg for its links and buttons", () => {
    render(<FooterSection variant="landing" />);
    for (const control of [
      screen.getByRole("link", { name: "home.nav.faq" }),
      screen.getByRole("link", { name: "home.footer.privacy" }),
      screen.getByRole("button", { name: "cookieConsent.settings" }),
    ]) {
      expect(control.className).toContain("min-h-11");
      expect(control.className).toContain("min-w-11");
      expect(control.className).toContain("lg:min-h-0");
      expect(control.className).not.toMatch(/(^|\s)min-w-0/);
    }
  });
});

// ---------- FooterCtaSection ----------
describe("FooterCtaSection", () => {
  const priceUsd = 24;

  it("renders title, subtitle and the price line", () => {
    render(
      <FooterCtaSection
        isAuthenticated={false}
        onRegister={vi.fn()}
        onGoPlatform={vi.fn()}
        priceUsd={priceUsd}
      />,
    );
    expect(screen.getByTestId("landing-final-cta")).toBeInTheDocument();
    expect(screen.getByText("home.cta.title")).toBeInTheDocument();
    expect(screen.getByText("home.cta.subtitle")).toBeInTheDocument();
    expect(screen.getByText("home.cta.priceLine")).toBeInTheDocument();
  });

  it("calls onRegister when not authenticated", () => {
    const onRegister = vi.fn();
    render(
      <FooterCtaSection
        isAuthenticated={false}
        onRegister={onRegister}
        onGoPlatform={vi.fn()}
        priceUsd={priceUsd}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "home.cta.button" }));
    expect(onRegister).toHaveBeenCalledOnce();
  });

  it("goes to the platform, without a price line, when authenticated", () => {
    const onGoPlatform = vi.fn();
    render(
      <FooterCtaSection
        isAuthenticated={true}
        onRegister={vi.fn()}
        onGoPlatform={onGoPlatform}
        priceUsd={priceUsd}
      />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "home.hero.ctaGoPlatform" }),
    );
    expect(onGoPlatform).toHaveBeenCalledOnce();
    expect(screen.queryByText("home.cta.priceLine")).toBeNull();
  });
});

// ---------- AiLimitsSection ----------
describe("AiLimitsSection", () => {
  it("names the three things the AI does not do", () => {
    render(<AiLimitsSection />);
    expect(screen.getByTestId("ai-limits")).toHaveAttribute(
      "aria-labelledby",
      "limits-title",
    );
    expect(
      screen.getByRole("heading", { name: "home.limits.title" }),
    ).toHaveAttribute("id", "limits-title");
    for (const key of ["find", "apply", "edit"]) {
      expect(screen.getByText(`home.limits.${key}.title`)).toBeInTheDocument();
      expect(
        screen.getByText(`home.limits.${key}.description`),
      ).toBeInTheDocument();
    }
  });
});

// ---------- HeroPicture ----------
describe("HeroPicture", () => {
  it("is one labelled figure with its drawn content hidden from assistive tech", () => {
    render(<HeroPicture />);
    const picture = screen.getByTestId("hero-picture");
    expect(picture).toHaveAttribute("aria-label", "home.hero.picture.label");
    expect(
      screen
        .getByText("home.hero.picture.experienceAfter")
        .closest("[aria-hidden]"),
    ).toHaveAttribute("aria-hidden", "true");
  });

  it("shows the edit-by-edit review with Keep and Skip", () => {
    render(<HeroPicture />);
    for (const key of [
      "title",
      "company",
      "summaryBefore",
      "summaryAfter",
      "experienceBefore",
      "experienceAfter",
      "skip",
      "keep",
      "originalNote",
    ]) {
      expect(screen.getByText(`home.hero.picture.${key}`)).toBeInTheDocument();
    }
  });

  it("is not a working control", () => {
    render(<HeroPicture />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

// ---------- JsonLd ----------
describe("JsonLd", () => {
  it("renders null (no visible UI)", () => {
    const { container } = render(<JsonLd />);
    expect(container.innerHTML).toBe("");
  });

  it("injects script tag in document head", () => {
    render(<JsonLd />);
    const script = document.getElementById("jobber-jsonld");
    expect(script).toBeTruthy();
    expect(script?.getAttribute("type")).toBe("application/ld+json");
    const schema = JSON.parse(script?.textContent ?? "{}")["@graph"];
    expect(
      schema.find((node: { "@type": string }) => node["@type"] === "WebSite"),
    ).not.toHaveProperty("potentialAction");
    expect(
      schema.find(
        (node: { "@type": string }) => node["@type"] === "Organization",
      ).sameAs,
    ).toEqual([CHROME_WEB_STORE_URL, MCP_REGISTRY_URL, GLAMA_URL]);
    // Structure only: exact localized names and offer text are package D's.
    expect(schema.map((node: { "@type": string }) => node["@type"])).toEqual(
      expect.arrayContaining(["WebApplication", "WebSite", "Organization"]),
    );
    expect(schema[0].offers).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ price: "0" }),
        expect.objectContaining({ price: "24", priceCurrency: "USD" }),
      ]),
    );
  });
});
