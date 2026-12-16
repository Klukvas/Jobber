import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import Pricing from "../Pricing";
import Home from "../Home";
import Blog from "../Blog";
import BlogPost from "../BlogPost";
import FeatureApplications from "../FeatureApplications";
import FeatureResumeBuilder from "../FeatureResumeBuilder";
import FeatureResumeTailoring from "../FeatureResumeTailoring";
import FeatureCoverLetters from "../FeatureCoverLetters";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", getFixedT: () => (key: string) => key },
  }),
}));

const navigate = vi.fn();
const auth = { isAuthenticated: false };

vi.mock("react-router-dom", () => ({
  useNavigate: () => navigate,
  useParams: () => ({}),
  useLocation: vi.fn(() => ({ pathname: "/", search: "", hash: "" })),
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  Navigate: () => null,
}));

vi.mock("@/shared/lib/usePageMeta", () => ({
  usePageMeta: vi.fn(),
}));

vi.mock("@/stores/authStore", () => ({
  useAuthStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({
      user: null,
      isAuthenticated: auth.isAuthenticated,
      setAuth: vi.fn(),
      clearAuth: vi.fn(),
    }),
}));

vi.mock("@/features/auth/modals/LoginModal", () => ({
  LoginModal: () => null,
}));

vi.mock("@/features/auth/modals/RegisterModal", () => ({
  RegisterModal: () => null,
}));

vi.mock("@/features/auth/modals/ForgotPasswordModal", () => ({
  ForgotPasswordModal: () => null,
}));

vi.mock("@/features/home/components/HomeNavbar", () => ({
  HomeNavbar: () => <nav data-testid="home-navbar" />,
}));

vi.mock("@/features/home/components/JsonLd", () => ({
  JsonLd: () => null,
}));

vi.mock("@/features/home/components/HeroSection", () => ({
  HeroSection: () => <div data-testid="hero-section" />,
}));

vi.mock("@/features/home/components/SocialProofBar", () => ({
  SocialProofBar: () => null,
}));

vi.mock("@/features/home/components/FeaturesSection", () => ({
  FeaturesSection: () => null,
}));

vi.mock("@/features/home/components/HowItWorksSection", () => ({
  HowItWorksSection: () => null,
}));

vi.mock("@/features/home/components/AiHighlightSection", () => ({
  AiHighlightSection: () => null,
}));

vi.mock("@/features/home/components/FooterCtaSection", () => ({
  FooterCtaSection: () => null,
}));

vi.mock("@/features/home/components/FooterSection", () => ({
  FooterSection: () => <footer data-testid="footer-section" />,
}));

vi.mock("@/features/blog/lib/blogLoader", () => ({
  getAllPosts: () => [],
  getPostBySlug: () => undefined,
}));

vi.mock("@/features/blog/components/BlogHeader", () => ({
  BlogHeader: () => <div data-testid="blog-header" />,
}));

vi.mock("@/features/blog/components/BlogPostCard", () => ({
  BlogPostCard: () => null,
}));

vi.mock("@/features/blog/components/BlogArticle", () => ({
  BlogArticle: () => null,
}));

vi.mock("@/shared/ui/BrowserMockup", () => ({
  BrowserMockup: () => <div data-testid="browser-mockup" />,
}));

describe("Pricing", () => {
  it("shows the pricing comparison and Pro price", () => {
    const { container } = render(<Pricing />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "pricingPage.title",
    );
    const rows = screen.getByRole("table").querySelectorAll("tbody tr");
    expect(
      Array.from(rows, (row) =>
        Array.from(row.children, (cell) => cell.textContent),
      ),
    ).toEqual([
      ["pricingPage.jobs", "25", "100"],
      ["pricingPage.resumes", "1", "10"],
      ["pricingPage.builders", "2", "10"],
      ["pricingPage.letters", "1", "10"],
      ["pricingPage.credits", "30", "500"],
      ["pricingPage.mcp", "pricingPage.unavailable", "pricingPage.included"],
    ]);
    expect(container).toHaveTextContent("$24");
  });

  it.each([
    ["", "/register?returnTo=%2Fpricing"],
    ["?ref=home", "/register?returnTo=%2Fpricing%3Fref%3Dhome"],
  ])(
    "preserves the pricing signup return path for search %j",
    (search, href) => {
      vi.mocked(useLocation).mockReturnValueOnce({
        pathname: "/pricing",
        search,
        hash: "",
        state: null,
        key: "default",
      });
      render(<Pricing />);
      expect(
        screen.getByRole("link", { name: "home.pricing.freeCta" }),
      ).toHaveAttribute("href", href);
    },
  );
});

describe("Home", () => {
  it("renders without crash", () => {
    render(<Home />);
    expect(screen.getByTestId("home-navbar")).toBeInTheDocument();
  });

  it("renders hero section", () => {
    render(<Home />);
    expect(screen.getByTestId("hero-section")).toBeInTheDocument();
  });

  it("renders footer", () => {
    render(<Home />);
    expect(screen.getByTestId("footer-section")).toBeInTheDocument();
  });
});

describe("Blog", () => {
  it("renders without crash", () => {
    render(<Blog />);
    expect(screen.getByTestId("home-navbar")).toBeInTheDocument();
  });

  it("shows no posts message when empty", () => {
    render(<Blog />);
    expect(screen.getByText("blog.noPosts")).toBeInTheDocument();
  });
});

describe("BlogPost", () => {
  it("renders without crash", () => {
    render(<BlogPost />);
    expect(screen.getByTestId("home-navbar")).toBeInTheDocument();
  });

  it("shows not found when no slug matches", () => {
    render(<BlogPost />);
    expect(screen.getByText("blog.notFound")).toBeInTheDocument();
  });

  it("shows back to blog link", () => {
    render(<BlogPost />);
    expect(screen.getAllByText("blog.backToBlog").length).toBeGreaterThan(0);
  });
});

describe("FeatureApplications", () => {
  it("renders without crash", () => {
    render(<FeatureApplications />);
    expect(screen.getByTestId("home-navbar")).toBeInTheDocument();
  });

  it("shows hero title", () => {
    render(<FeatureApplications />);
    expect(
      screen.getByText("featurePages.applications.hero.title"),
    ).toBeInTheDocument();
  });

  it("shows CTA section", () => {
    render(<FeatureApplications />);
    expect(
      screen.getByText("featurePages.applications.cta.title"),
    ).toBeInTheDocument();
  });
});

describe("FeatureResumeBuilder", () => {
  it("renders without crash", () => {
    render(<FeatureResumeBuilder />);
    expect(screen.getByTestId("home-navbar")).toBeInTheDocument();
  });

  it("shows hero title", () => {
    render(<FeatureResumeBuilder />);
    expect(
      screen.getByText("featurePages.resumeBuilder.hero.title"),
    ).toBeInTheDocument();
  });

  it("shows CTA section", () => {
    render(<FeatureResumeBuilder />);
    expect(
      screen.getByText("featurePages.resumeBuilder.cta.title"),
    ).toBeInTheDocument();
  });
});

describe("FeatureCoverLetters", () => {
  it("renders without crash", () => {
    render(<FeatureCoverLetters />);
    expect(screen.getByTestId("home-navbar")).toBeInTheDocument();
  });

  it("shows hero title", () => {
    render(<FeatureCoverLetters />);
    expect(
      screen.getByText("featurePages.coverLetters.hero.title"),
    ).toBeInTheDocument();
  });

  it("shows CTA section", () => {
    render(<FeatureCoverLetters />);
    expect(
      screen.getByText("featurePages.coverLetters.cta.title"),
    ).toBeInTheDocument();
  });
});

describe("FeatureResumeTailoring", () => {
  it.each([
    [false, "/register"],
    [true, "/app/jobs"],
  ] as const)(
    "routes both CTAs when authenticated is %s",
    (authenticated, destination) => {
      vi.mocked(useLocation).mockReturnValueOnce({
        pathname: "/features/resume-tailoring",
        search: "",
        hash: "",
        state: null,
        key: "default",
      });
      auth.isAuthenticated = authenticated;
      try {
        render(<FeatureResumeTailoring />);
        for (const key of ["hero.cta", "cta.button"]) {
          navigate.mockClear();
          fireEvent.click(
            screen.getByRole("button", {
              name: `featurePages.resumeTailoring.${key}`,
            }),
          );
          expect(navigate).toHaveBeenCalledWith(
            expect.stringMatching(new RegExp(`^${destination}(?:[?]|$)`)),
          );
        }
      } finally {
        auth.isAuthenticated = false;
      }
    },
  );

  it("shows the review, FAQ and call to action", () => {
    render(<FeatureResumeTailoring />);
    expect(screen.getByTestId("home-navbar")).toBeInTheDocument();
    for (const key of ["hero.title", "cta.title", "faq.title"]) {
      expect(
        screen.getByRole("heading", {
          name: `featurePages.resumeTailoring.${key}`,
        }),
      ).toBeInTheDocument();
    }
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("figure")).toHaveClass("dark", "landing-override");
    expect(
      screen.getByText("featurePages.resumeTailoring.parts.source"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /home.footer.pricing/ }),
    ).toHaveAttribute("href", "/pricing");
  });
});
