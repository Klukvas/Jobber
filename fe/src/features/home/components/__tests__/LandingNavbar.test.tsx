import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { useThemeStore } from "@/stores/themeStore";
import { LandingNavbar } from "../LandingNavbar";

const changeLanguage = vi.fn();

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en", changeLanguage },
  }),
}));

vi.mock("@/shared/ui/LanguageSwitcher", () => ({
  LanguageSwitcher: () => <div data-testid="lang-switcher" />,
}));

const props = {
  isAuthenticated: false,
  onLogin: vi.fn(),
  onRegister: vi.fn(),
  onGoPlatform: vi.fn(),
};

function renderNavbar(
  overrides: Partial<React.ComponentProps<typeof LandingNavbar>> = {},
) {
  return render(
    <MemoryRouter>
      <LandingNavbar {...props} {...overrides} />
    </MemoryRouter>,
  );
}

describe("LandingNavbar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useThemeStore.setState({ theme: "light" });
  });

  it("links the brand and the three anchors to Home sections", () => {
    renderNavbar();
    const nav = screen.getByTestId("landing-nav");
    expect(screen.getByRole("link", { name: "home.nav.home" })).toHaveAttribute(
      "href",
      "/#top",
    );
    for (const [label, href] of [
      ["home.nav.features", "/#how-it-works"],
      ["home.nav.pricing", "/#pricing"],
      ["home.nav.faq", "/#faq"],
    ]) {
      const link = within(nav).getAllByRole("link", { name: label })[0];
      expect(link).toHaveAttribute("href", href);
    }
  });

  it("links anchors that exist on the page in place, in the bar and the menu", () => {
    render(
      <MemoryRouter initialEntries={["/pricing"]}>
        <LandingNavbar {...props} inPageAnchors={["pricing"]} />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByTestId("landing-menu-toggle"));
    const pricing = screen.getAllByRole("link", { name: "home.nav.pricing" });
    expect(pricing).toHaveLength(2);
    for (const link of pricing) {
      expect(link).toHaveAttribute("href", "/pricing#pricing");
    }
    for (const link of screen.getAllByRole("link", { name: "home.nav.faq" })) {
      expect(link).toHaveAttribute("href", "/#faq");
    }
  });

  it("keeps the features dropdown out of the landing bar", () => {
    renderNavbar();
    expect(screen.queryByRole("menu")).toBeNull();
  });

  describe("theme controls", () => {
    it("shows the icon toggle in the desktop cluster, after the language switcher", () => {
      renderNavbar();
      const toggle = screen.getByTestId("landing-theme-toggle");
      const switcher = screen.getByTestId("lang-switcher");
      expect(toggle).toHaveAttribute("aria-label", "settings.switchToDark");
      expect(
        switcher.compareDocumentPosition(toggle) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("flips the theme from the icon toggle and relabels it", () => {
      renderNavbar();
      fireEvent.click(screen.getByTestId("landing-theme-toggle"));
      expect(useThemeStore.getState().theme).toBe("dark");
      expect(screen.getByTestId("landing-theme-toggle")).toHaveAttribute(
        "aria-label",
        "settings.switchToLight",
      );
    });

    it("keeps focus on the icon toggle after it flips the theme", () => {
      renderNavbar();
      const toggle = screen.getByTestId("landing-theme-toggle");
      toggle.focus();
      fireEvent.click(toggle);
      expect(screen.getByTestId("landing-theme-toggle")).toHaveFocus();
    });

    it("offers a Light and Dark group in the mobile menu and keeps the menu open", () => {
      renderNavbar();
      const toggle = screen.getByTestId("landing-menu-toggle");
      expect(screen.queryByTestId("landing-theme-choice")).toBeNull();
      fireEvent.click(toggle);

      const group = screen.getByRole("group", { name: "settings.theme" });
      const light = within(group).getByRole("button", { name: "settings.light" });
      const dark = within(group).getByRole("button", { name: "settings.dark" });
      expect(light).toHaveAttribute("aria-pressed", "true");
      expect(dark).toHaveAttribute("aria-pressed", "false");

      fireEvent.click(dark);
      expect(useThemeStore.getState().theme).toBe("dark");
      expect(dark).toHaveAttribute("aria-pressed", "true");
      expect(toggle).toHaveAttribute("aria-expanded", "true");
    });

    it("places the theme group after the language chips", () => {
      renderNavbar();
      fireEvent.click(screen.getByTestId("landing-menu-toggle"));
      const languages = screen.getByRole("group", {
        name: "common.changeLanguage",
      });
      const theme = screen.getByTestId("landing-theme-choice");
      expect(
        languages.compareDocumentPosition(theme) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("leaves the theme alone when the language changes", () => {
      useThemeStore.setState({ theme: "dark" });
      renderNavbar();
      fireEvent.click(screen.getByTestId("landing-menu-toggle"));
      fireEvent.click(screen.getByRole("button", { name: "RU" }));
      expect(changeLanguage).toHaveBeenCalledWith("ru");
      expect(useThemeStore.getState().theme).toBe("dark");
    });

    it("marks the current language chip", () => {
      renderNavbar();
      fireEvent.click(screen.getByTestId("landing-menu-toggle"));
      expect(screen.getByRole("button", { name: "EN" })).toHaveAttribute(
        "aria-current",
        "true",
      );
      expect(screen.getByRole("button", { name: "RU" })).not.toHaveAttribute(
        "aria-current",
      );
    });
  });

  it("keeps Start free visible outside the mobile menu", () => {
    renderNavbar();
    expect(screen.getByTestId("landing-mobile-cta")).toHaveTextContent(
      "home.hero.cta",
    );
  });

  it("registers from the persistent mobile CTA after focusing the menu trigger", () => {
    renderNavbar();
    fireEvent.click(screen.getByTestId("landing-mobile-cta"));
    expect(props.onRegister).toHaveBeenCalledOnce();
    expect(screen.getByTestId("landing-menu-toggle")).toHaveFocus();
  });

  it("opens login from the menu and leaves focus on the trigger", () => {
    renderNavbar();
    const toggle = screen.getByTestId("landing-menu-toggle");
    expect(toggle).toHaveAttribute("aria-controls", "home-mobile-menu");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const menu = document.getElementById("home-mobile-menu")!;
    fireEvent.click(within(menu).getByText("home.nav.login"));
    expect(props.onLogin).toHaveBeenCalledOnce();
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("closes the menu on Escape and returns focus to the trigger", () => {
    renderNavbar();
    const toggle = screen.getByTestId("landing-menu-toggle");
    fireEvent.click(toggle);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("collapses the menu when an anchor is chosen", () => {
    renderNavbar();
    const toggle = screen.getByTestId("landing-menu-toggle");
    fireEvent.click(toggle);
    const menu = document.getElementById("home-mobile-menu")!;
    fireEvent.click(within(menu).getByText("home.nav.pricing"));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("collapses an open menu on Start free and on the brand link", () => {
    renderNavbar();
    const toggle = screen.getByTestId("landing-menu-toggle");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByTestId("landing-mobile-cta"));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("link", { name: "home.nav.home" }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("collapses the menu when keyboard focus leaves the header", () => {
    render(
      <MemoryRouter>
        <LandingNavbar {...props} />
        <button type="button">page content</button>
      </MemoryRouter>,
    );
    const toggle = screen.getByTestId("landing-menu-toggle");
    fireEvent.click(toggle);
    fireEvent.blur(screen.getByTestId("landing-nav"), {
      relatedTarget: screen.getByText("page content"),
    });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("offers Go to Platform and no login when signed in", () => {
    renderNavbar({ isAuthenticated: true });
    expect(screen.queryByText("home.nav.login")).toBeNull();
    fireEvent.click(screen.getByTestId("landing-mobile-cta"));
    expect(props.onGoPlatform).toHaveBeenCalledOnce();
  });

  it("publishes the header row height as the top inset", () => {
    renderNavbar();
    expect(
      document.documentElement.style.getPropertyValue("--app-top-inset"),
    ).not.toBe("");
  });
});
