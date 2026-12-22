import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HeroSection, type HeroSectionProps } from "../HeroSection";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
}));

function renderHero(overrides: Partial<HeroSectionProps> = {}) {
  const props: HeroSectionProps = {
    isAuthenticated: false,
    onRegister: vi.fn(),
    onGoPlatform: vi.fn(),
    freeCredits: 30,
    freeRuns: 4,
    priceUsd: 24,
    ...overrides,
  };
  render(
    <MemoryRouter>
      <HeroSection {...props} />
    </MemoryRouter>,
  );
  return props;
}

describe("HeroSection", () => {
  it("renders the headline and subtitle keys", () => {
    renderHero();
    expect(
      screen.getByRole("heading", { level: 1, name: "home.hero.title" }),
    ).toBeInTheDocument();
    expect(screen.getByText("home.hero.subtitle")).toBeInTheDocument();
  });

  it("is static: no secondary CTA, badge, caret, tabs or recordings", () => {
    const { container } = render(
      <MemoryRouter>
        <HeroSection
          isAuthenticated={false}
          onRegister={vi.fn()}
          onGoPlatform={vi.fn()}
          freeCredits={30}
          freeRuns={4}
          priceUsd={24}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByText("home.hero.ctaSecondary")).toBeNull();
    expect(screen.queryByText("home.hero.badge")).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(container.querySelector("video")).toBeNull();
    expect(container.querySelector(".hero-caret")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("registers from the Start free CTA when signed out", () => {
    const { onRegister, onGoPlatform } = renderHero();
    const cta = screen.getByTestId("hero-cta");
    expect(cta).toHaveTextContent("home.hero.cta");
    fireEvent.click(cta);
    expect(onRegister).toHaveBeenCalledOnce();
    expect(onGoPlatform).not.toHaveBeenCalled();
  });

  it("goes to the platform, with no price line, when signed in", () => {
    const { onRegister, onGoPlatform } = renderHero({ isAuthenticated: true });
    const cta = screen.getByTestId("hero-cta");
    expect(cta).toHaveTextContent("home.hero.ctaGoPlatform");
    fireEvent.click(cta);
    expect(onGoPlatform).toHaveBeenCalledOnce();
    expect(onRegister).not.toHaveBeenCalled();
    expect(screen.queryByTestId("hero-price-line")).toBeNull();
  });

  it("shows the price line and the copy-limit note next to the CTA", () => {
    renderHero();
    const line = screen.getByTestId("hero-price-line");
    expect(line).toHaveTextContent("home.hero.priceLine");
    expect(line).toHaveTextContent("home.pricing.copyLimit");
  });

  it("renders the tailoring picture beside the copy", () => {
    renderHero();
    expect(screen.getByTestId("hero-picture")).toBeInTheDocument();
    expect(screen.getByTestId("landing-hero")).toContainElement(
      screen.getByTestId("hero-picture"),
    );
  });

  it("sizes the CTA as a landing button with a 50px minimum", () => {
    renderHero();
    expect(screen.getByTestId("hero-cta").className).toContain("min-h-[50px]");
  });
});
