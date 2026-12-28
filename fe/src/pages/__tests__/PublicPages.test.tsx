import { usePageMeta } from "@/shared/lib/usePageMeta";
import CompareHub from "../CompareHub";
import { CHECKED_ON, COMPETITORS } from "@/features/compare/competitors";
import { HUB } from "@/features/compare/hub";
import { ComparePage } from "@/features/compare/components/ComparePage";
import { GUIDES } from "@/features/guides/guides";
import { GuidePage } from "@/features/guides/components/GuidePage";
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

const flags = vi.hoisted(() => ({ PAYMENTS: false }));
vi.mock("@/shared/lib/features", () => ({ FEATURES: flags }));
const translate = vi.fn((key: string) => key);

vi.mock("react-i18next", () => ({
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
  useTranslation: () => ({
    t: translate,
    i18n: { language: "en", getFixedT: () => (key: string) => key },
  }),
}));

vi.mock("i18next", () => ({
  default: { language: "ru", on: vi.fn(), off: vi.fn() },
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

vi.mock("@/features/home/components/LandingNavbar", () => ({
  LandingNavbar: () => <nav data-testid="home-navbar" />,
}));

vi.mock("@/features/home/components/JsonLd", () => ({
  JsonLd: () => null,
}));

vi.mock("@/features/home/components/HeroSection", () => ({
  HeroSection: () => <div data-testid="hero-section" />,
}));

vi.mock("@/features/home/components/FooterCtaSection", () => ({
  FooterCtaSection: () => null,
}));

vi.mock("@/features/home/components/FooterSection", () => ({
  FooterSection: () => <footer data-testid="footer-section" />,
}));

const blogPosts = vi.hoisted(() => ({ list: [] as { slug: string }[] }));
vi.mock("@/features/blog/lib/blogLoader", () => ({
  getAllPosts: () => blogPosts.list,
  getPostBySlug: () => undefined,
}));

vi.mock("@/features/blog/components/BlogIndexJsonLd", () => ({
  BlogIndexJsonLd: () => null,
}));

vi.mock("@/features/blog/components/BlogHeader", () => ({
  BlogHeader: () => <div data-testid="blog-header" />,
}));

vi.mock("@/features/blog/components/BlogPostListItem", () => ({
  BlogPostListItem: () => null,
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
    expect(container.querySelectorAll("#pricing table")).toHaveLength(1);
    expect(container.querySelectorAll("#pricing tbody > tr")).toHaveLength(7);
    const page = screen.getByTestId("pricing-page");
    expect(page).not.toHaveClass("dark");
    expect(page.closest(".landing")).not.toBeNull();
    expect(screen.getByTestId("pricing-legal")).toBeVisible();
    expect(screen.getByTestId("pricing-table")).toHaveTextContent("$24");
    expect(screen.getByText("home.pricing.subtitle")).toBeVisible();
    expect(screen.queryByText("pricingPage.description")).toBeNull();
    expect(screen.queryByText("home.pricing.title")).toBeNull();
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(screen.getByRole("region", { name: "pricingPage.title" })).toHaveAttribute(
      "id",
      "pricing",
    );
    expect(translate).toHaveBeenCalledWith("pricingPage.description", {
      freeJobs: 25, proJobs: 100, freeCredits: 30, proCredits: 500, price: 24,
    });
    expect(usePageMeta).toHaveBeenCalledWith({
      titleKey: "pricingPage.title", description: "pricingPage.description",
    });
  });

  it.each([
    ["", "/register?returnTo=%2Fpricing"],
    ["?ref=home", "/register?returnTo=%2Fpricing%3Fref%3Dhome"],
    ["?next=/app/jobs", "/register?next=%2Fapp%2Fjobs&returnTo=%2Fpricing%3Fnext%3D%2Fapp%2Fjobs"],
  ])("preserves registration context for %j", (search, destination) => {
    vi.mocked(useLocation).mockReturnValueOnce({
      pathname: "/pricing", search, hash: "", state: null, key: "default",
    });
    flags.PAYMENTS = true;
    try {
      render(<Pricing />);
      for (const plan of ["free", "pro"]) {
        navigate.mockClear();
        fireEvent.click(screen.getByTestId(`pricing-${plan}-cta`));
        // The modal opens over this page, so the page rides along in state.
        expect(navigate).toHaveBeenCalledWith(destination, {
          state: {
            authBackground: expect.objectContaining({
              location: expect.objectContaining({ pathname: "/pricing", search }),
            }),
          },
        });
      }
    } finally {
      flags.PAYMENTS = false;
    }
  });

  it.each([true, false])("routes signed-in buttons with payments=%s", (payments) => {
    auth.isAuthenticated = true;
    flags.PAYMENTS = payments;
    try {
      render(<Pricing />);
      navigate.mockClear();
      fireEvent.click(screen.getByTestId("pricing-free-cta"));
      expect(navigate).toHaveBeenCalledWith("/app/jobs");
      navigate.mockClear();
      const pro = screen.getByTestId("pricing-pro-cta");
      fireEvent.click(pro);
      if (payments) expect(navigate).toHaveBeenCalledWith("/app/settings?choosePlan=1");
      else {
        expect(pro).toBeDisabled();
        expect(navigate).not.toHaveBeenCalled();
      }
    } finally {
      auth.isAuthenticated = false;
      flags.PAYMENTS = false;
    }
  });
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

  it("keeps an explicit list role on the unstyled post list", () => {
    blogPosts.list = [{ slug: "a" }, { slug: "b" }];
    try {
      const { container } = render(<Blog />);
      expect(container.querySelector("ol")).toHaveAttribute("role", "list");
    } finally {
      blogPosts.list = [];
    }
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
          const [to, options] = navigate.mock.calls[0];
          expect(to).toMatch(new RegExp(`^${destination}(?:[?]|$)`));
          // Only the auth modal is drawn over the page.
          expect(options?.state?.authBackground !== undefined).toBe(
            !authenticated,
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
    expect(screen.getByTestId("hero-picture")).toBeInTheDocument();
    expect(
      screen.getByText("featurePages.resumeTailoring.parts.source"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /home.footer.pricing/ }),
    ).toHaveAttribute("href", "/pricing");
  });
});

describe("comparison and connector pages", () => {
  const guide = GUIDES[0];
  const cases = [
    {
      page: HUB,
      element: <CompareHub />,
      path: "/compare",
      caption: "Job trackers at a glance",
    },
    ...COMPETITORS.map((page) => ({
      page,
      element: <ComparePage competitor={page} />,
      path: "/compare/" + page.slug,
      caption: "Cursopus vs " + page.name,
    })),
    {
      page: guide,
      element: <GuidePage guide={guide} />,
      path: "/guides/" + guide.slug,
      caption: null,
    },
  ];
  it.each(cases)(
    "renders $path with matching structured data and auth destinations",
    ({ page, element, path, caption }) => {
      document.documentElement.lang = "ru";
      const { container, unmount } = render(element);
      expect(document.documentElement.lang).toBe("en");
      expect(screen.getByRole("main")).toHaveAttribute("lang", "en");
      expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
        page.heading,
      );
      if (caption) {
        expect(
          screen.getByRole("table", { name: caption }),
        ).toBeInTheDocument();
        expect(screen.getByRole("list", { name: "Sources" })).toHaveTextContent(
          `Checked ${CHECKED_ON}`,
        );
        for (const link of screen
          .getByRole("list", { name: "Sources" })
          .querySelectorAll("a")) {
          expect(link.textContent).not.toMatch(/https?:|chatgpt|\.co[m]?\//i);
          if (link.hostname === "cursopus.com")
            expect(link.rel).not.toContain("nofollow");
          else expect(link.rel).toBe("nofollow noopener noreferrer");
        }
        for (const link of container.querySelectorAll('a[href^="#source-"]'))
          expect(
            document.querySelector(link.getAttribute("href")!),
          ).not.toBeNull();
        if ("name" in page)
          expect(
            screen.getByRole("heading", {
              name: "Where " + page.name + " is better",
            }),
          ).toBeInTheDocument();
      }
      expect(
        screen.getAllByRole("link", { name: "Create a Cursopus account" })[0],
      ).toHaveAttribute(
        "href",
        "/register?returnTo=" + encodeURIComponent(path),
      );
      const id = caption ? "compare-page-jsonld" : "guide-page-jsonld";
      const json = document.getElementById(id)!.textContent!;
      expect(json).not.toMatch(/"(Review|AggregateRating|Product|HowTo)"/);
      const [breadcrumbs, faq, article] = JSON.parse(json)["@graph"];
      const paths =
        path === "/compare"
          ? ["/", path]
          : ["/", caption ? "/compare" : "/docs/mcp", path];
      expect(breadcrumbs["@type"]).toBe("BreadcrumbList");
      expect(breadcrumbs.itemListElement).toEqual(
        paths.map((p, i) =>
          expect.objectContaining({
            position: i + 1,
            item: "https://cursopus.com" + p,
          }),
        ),
      );
      expect(faq["@type"]).toBe("FAQPage");
      expect(faq.mainEntity).toEqual(
        Array.from(container.querySelectorAll("dt"), (dt) => ({
          "@type": "Question",
          name: dt.textContent,
          acceptedAnswer: {
            "@type": "Answer",
            text: dt.nextElementSibling?.textContent,
          },
        })),
      );
      expect(faq.mainEntity).toHaveLength(page.faq.length);
      if (!caption)
        expect(article).toMatchObject({
          "@type": "TechArticle",
          dateModified: guide.checkedOn,
        });
      unmount();
      expect(document.documentElement.lang).toBe("ru");
      expect(document.getElementById(id)).toBeNull();
      auth.isAuthenticated = true;
      try {
        render(element);
        expect(
          screen.getAllByRole("link", {
            name: caption ? "Open job tracker" : "Open connector settings",
          })[0],
        ).toHaveAttribute("href", caption ? "/app/jobs" : "/app/settings");
      } finally {
        auth.isAuthenticated = false;
      }
    },
  );
});
