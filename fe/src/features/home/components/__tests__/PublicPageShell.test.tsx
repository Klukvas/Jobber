import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { useAuthStore } from "@/stores/authStore";
import { scrollToSection } from "@/shared/lib/scrollToSection";
import { PublicPageShell } from "../PublicPageShell";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "ru", changeLanguage: vi.fn() },
  }),
}));

vi.mock("@/shared/ui/LanguageSwitcher", () => ({
  LanguageSwitcher: () => <div data-testid="lang-switcher" />,
}));

vi.mock("@/shared/lib/scrollToSection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/lib/scrollToSection")>()),
  scrollToSection: vi.fn(),
}));

function CurrentUrl() {
  const { pathname, search, hash } = useLocation();
  return <output data-testid="url">{pathname + search + hash}</output>;
}

function renderShell(
  props: Partial<React.ComponentProps<typeof PublicPageShell>> = {},
  entry = "/pricing",
) {
  return render(
    <MemoryRouter initialEntries={[entry]}>
      <PublicPageShell returnPath="/pricing" {...props}>
        <p>page body</p>
      </PublicPageShell>
      <CurrentUrl />
    </MemoryRouter>,
  );
}

const url = () => screen.getByTestId("url").textContent;

describe("PublicPageShell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ isAuthenticated: false });
    document.documentElement.lang = "en";
  });

  it("renders the .landing scope with the test id, navbar, content and landing footer", () => {
    renderShell({ testId: "pricing-page" });
    const root = screen.getByTestId("pricing-page");
    expect(root).toHaveClass("landing");
    expect(root).not.toHaveClass("landing-home");
    expect(root).toContainElement(screen.getByTestId("landing-nav"));
    expect(root).toContainElement(screen.getByText("page body"));
    expect(root).toContainElement(screen.getByTestId("landing-footer"));
  });

  it("starts the tab order with a skip link that moves focus into <main>", () => {
    renderShell();
    const skip = screen.getByRole("link", { name: "skipToContent" });
    const firstFocusable = screen
      .getByTestId("landing-footer")
      .ownerDocument.querySelector<HTMLElement>("a[href], button");
    expect(firstFocusable).toBe(skip);
    expect(skip).toHaveClass("sr-only", "focus:not-sr-only");

    fireEvent.click(skip);

    const main = screen.getByRole("main");
    expect(skip).toHaveAttribute("href", `#${main.id}`);
    expect(main).toHaveAttribute("tabindex", "-1");
    expect(document.activeElement).toBe(main);
    // Focus moved by hand: the URL keeps no #main-content.
    expect(url()).toBe("/pricing");
  });

  it("sets lang on <main> only when contentLang is given", () => {
    const { unmount } = renderShell();
    expect(screen.getByRole("main")).not.toHaveAttribute("lang");
    unmount();
    renderShell({ contentLang: "en", mainClassName: "wrap-anywhere" });
    const main = screen.getByRole("main");
    expect(main).toHaveAttribute("lang", "en");
    expect(main).toHaveClass("flex-1", "wrap-anywhere");
  });

  it("wraps the navbar and footer in chrome carrying the UI language", () => {
    renderShell({ contentLang: "en" });
    const navWrapper = screen.getByTestId("landing-nav").closest("[lang]");
    const footerWrapper = screen.getByTestId("landing-footer").closest("[lang]");
    expect(navWrapper).toHaveAttribute("lang", "ru");
    expect(navWrapper).toHaveClass("contents");
    expect(footerWrapper).toHaveAttribute("lang", "ru");
    expect(document.documentElement.lang).toBe("en");
  });

  describe("auth destinations", () => {
    it("Pricing-style props keep the search and return to the page", () => {
      renderShell(
        { returnPath: "/pricing?next=%2Fapp%2Fjobs", authSearch: "?next=%2Fapp%2Fjobs" },
        "/pricing?next=%2Fapp%2Fjobs",
      );
      fireEvent.click(screen.getByTestId("landing-mobile-cta"));
      expect(url()).toBe(
        "/register?next=%2Fapp%2Fjobs&returnTo=%2Fpricing%3Fnext%3D%252Fapp%252Fjobs",
      );
    });

    it("feature-style props return to the page and skip next", () => {
      renderShell({ returnPath: "/features/applications" }, "/features/applications");
      fireEvent.click(screen.getByTestId("landing-menu-toggle"));
      fireEvent.click(
        within(document.getElementById("home-mobile-menu")!).getByText(
          "home.nav.login",
        ),
      );
      expect(url()).toBe("/login?returnTo=%2Ffeatures%2Fapplications");
    });

    it("omits close when the return path is the home page", () => {
      renderShell({ returnPath: "/" }, "/nonexistent");
      fireEvent.click(screen.getByTestId("landing-mobile-cta"));
      expect(url()).toBe("/register");
    });
  });

  it("sends a signed-in visitor to the platform path", () => {
    useAuthStore.setState({ isAuthenticated: true });
    renderShell({ platformPath: "/app/cover-letters" });
    fireEvent.click(screen.getByTestId("landing-mobile-cta"));
    expect(url()).toBe("/app/cover-letters");
  });

  it("defaults the signed-in destination to the jobs page", () => {
    useAuthStore.setState({ isAuthenticated: true });
    renderShell();
    fireEvent.click(screen.getByTestId("landing-mobile-cta"));
    expect(url()).toBe("/app/jobs");
  });

  describe("in-page anchors", () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it("links a declared anchor in place and other anchors to Home", () => {
      renderShell({ inPageAnchors: ["pricing"] });
      const nav = screen.getByTestId("landing-nav");
      expect(nav.querySelector('a[href="/pricing#pricing"]')).not.toBeNull();
      expect(nav.querySelector('a[href="/#faq"]')).not.toBeNull();
    });

    it("scrolls to the anchor after the link is followed", () => {
      renderShell({ inPageAnchors: ["pricing"] });
      expect(scrollToSection).not.toHaveBeenCalled();
      fireEvent.click(
        screen.getByTestId("landing-nav").querySelector('a[href="/pricing#pricing"]')!,
      );
      expect(url()).toBe("/pricing#pricing");
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(scrollToSection).toHaveBeenCalledWith("pricing", {
        behavior: "smooth",
      });
    });

    it("ignores a hash that is not a declared anchor", () => {
      renderShell({ inPageAnchors: ["pricing"] }, "/pricing#faq");
      act(() => {
        vi.advanceTimersByTime(150);
      });
      expect(scrollToSection).not.toHaveBeenCalled();
    });
  });
});
