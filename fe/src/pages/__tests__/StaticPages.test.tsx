import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { useAuthStore } from "@/stores/authStore";
import Privacy from "../Privacy";
import Terms from "../Terms";
import Refund from "../Refund";
import McpDocs from "../McpDocs";
import NotFound from "../NotFound";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({}),
  useLocation: () => ({ pathname: "/", search: "" }),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: () => null,
}));

vi.mock("@/features/home/components/PublicPageShell", () => ({
  PublicPageShell: ({
    children,
    contentLang,
  }: {
    children: React.ReactNode;
    contentLang?: string;
  }) => <main lang={contentLang}>{children}</main>,
}));

vi.mock("@/shared/lib/usePageMeta", () => ({
  usePageMeta: vi.fn(),
}));

describe("Privacy", () => {
  it("discloses AI content sharing without promising automated account deletion", () => {
    const { container } = render(<Privacy />);
    expect(container.textContent).toContain("cover letters and interview practice content");
    expect(container.textContent).not.toContain("delete your account and all associated data at any time from");
    expect(screen.getByRole("link", { name: "Creem's Privacy Policy" })).toHaveAttribute("href", "https://www.creem.io/privacy");
  });
  it("says what Metrilark receives, where it runs and that it sets no cookies", () => {
    const { container } = render(<Privacy />);
    const text = container.textContent?.replace(/\s+/g, " ");
    expect(text).toContain("Metrilark — our own web analytics service.");
    expect(text).toContain("only on our public pages, not inside your account");
    expect(text).toContain("your browser, operating system and device type");
    expect(text).toContain("It sets no cookies and stores nothing on your device.");
    expect(text).toContain("no usage data is sent to Google Analytics, PostHog or Metrilark");
    expect(text).toContain("The data and its backups are stored in Germany.");
    expect(text).toContain("page views for up to 13 months and aggregated statistics for up to 25 months");
    expect(text).toContain("encrypted backups for up to 35 days");
  });
  it("renders without crash and shows heading", () => {
    render(<Privacy />);
    expect(screen.getByText("Privacy Policy")).toBeInTheDocument();
  });

  it("renders the body in English inside the shell", () => {
    const { container } = render(<Privacy />);
    expect(container.querySelector('main[lang="en"]')).not.toBeNull();
  });
});

describe("Terms", () => {
  it("states finite paid limits, renewal and cancellation terms", () => {
    const { container } = render(<Terms />);
    expect(container.textContent).toContain("$24 USD per month");
    expect(container.textContent).toContain("500 AI credits per confirmed paid billing period");
    expect(container.textContent).toContain("automatically renew");
    expect(container.textContent).toContain("Manage Subscription");
    expect(container.textContent).not.toContain("unlimited access");
    expect(screen.getByRole("link", { name: "Buyer Terms of Service" })).toHaveAttribute("href", "https://www.creem.io/buyer-terms");
  });
  it("renders without crash and shows heading", () => {
    render(<Terms />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Terms of Service" }),
    ).toBeInTheDocument();
  });

  it("renders the body in English inside the shell", () => {
    const { container } = render(<Terms />);
    expect(container.querySelector('main[lang="en"]')).not.toBeNull();
  });
});

describe("Refund", () => {
  it("preserves the initial purchase refund promise without requiring a reason", () => {
    const { container } = render(<Refund />);
    expect(container.textContent).toContain("14 days");
    expect(container.textContent).toContain("initial purchase. No questions asked.");
    expect(container.textContent).toContain("No reason is required");
    expect(container.textContent).not.toContain("the reason for the refund");
    expect(container.textContent).toContain("mandatory consumer rights");
  });
  it("states what a refund ends and promises no prorated refund or credit", () => {
    const { container } = render(<Refund />);
    expect(container.textContent).toContain("A refund ends the refunded subscription");
    expect(container.textContent).toContain("credits of the refunded billing period are removed");
    expect(container.textContent).not.toContain("prorated");
  });
  it("renders without crash and shows heading", () => {
    render(<Refund />);
    expect(screen.getByText("Refund Policy")).toBeInTheDocument();
  });

  it("renders the body in English inside the shell", () => {
    const { container } = render(<Refund />);
    expect(container.querySelector('main[lang="en"]')).not.toBeNull();
  });
});

describe("McpDocs", () => {
  it("publishes the connector schema and signup links", () => {
    render(<McpDocs />);
    const schema = JSON.parse(document.getElementById("cursopus-mcp-jsonld")?.textContent ?? "{}");
    expect(schema).toMatchObject({ "@type": "SoftwareApplication", installUrl: "https://cursopus.com/api/mcp" });
    const links = screen.getAllByRole("link", { name: "Create a Cursopus account" });
    expect(links).toHaveLength(2);
    for (const link of links) expect(link).toHaveAttribute("href", "/register?returnTo=%2Fdocs%2Fmcp");
  });

  it("links signed-in readers to connector settings", () => {
    useAuthStore.setState({ isAuthenticated: true });
    try {
      render(<McpDocs />);
      const links = screen.getAllByRole("link", { name: "Open connector settings" });
      expect(links).toHaveLength(2);
      for (const link of links) expect(link).toHaveAttribute("href", "/app/settings");
    } finally {
      useAuthStore.setState({ isAuthenticated: false });
    }
  });

  it("documents every tool and marks which ones change data", () => {
    render(<McpDocs />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(17);
    expect(rows.filter((row) => row.textContent?.includes("Read only"))).toHaveLength(6);
    expect(rows.filter((row) => row.textContent?.includes("Write, asks first"))).toHaveLength(11);
  });

  it("states the server address and the plan it needs", () => {
    const { container } = render(<McpDocs />);
    expect(container.textContent).toContain("https://cursopus.com/api/mcp");
    expect(container.textContent).toContain("Pro plan");
    expect(container.textContent).toContain("There is no delete tool");
  });

  it("links to the privacy policy and support", () => {
    render(<McpDocs />);
    expect(screen.getAllByRole("link", { name: "Privacy Policy" })[0]).toHaveAttribute("href", "/privacy");
    expect(screen.getAllByRole("link", { name: "support@cursopus.com" })[0]).toHaveAttribute("href", "mailto:support@cursopus.com");
  });
});

describe("McpDocs footer", () => {
  it("leaves the footer to the shell", () => {
    render(<McpDocs />);
    expect(screen.queryByRole("contentinfo")).toBeNull();
  });
});

describe("NotFound", () => {
  it("renders without crash and shows 404", () => {
    render(<NotFound />);
    expect(screen.getByText("404")).toBeInTheDocument();
  });

  it("shows page title", () => {
    render(<NotFound />);
    expect(screen.getByText("notFound.title")).toBeInTheDocument();
  });

  it("shows description", () => {
    render(<NotFound />);
    expect(screen.getByText("notFound.description")).toBeInTheDocument();
  });

  it("shows navigation buttons", () => {
    render(<NotFound />);
    expect(screen.getAllByRole("link", { name: "blog.title" })[0]).toHaveAttribute("href", "/blog");
    expect(screen.getByText("notFound.goToApp")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "common.backToHome" })).toHaveAttribute("href", "/");
  });
});
