import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

import Home from "../Home";

vi.mock("react-i18next", () => ({
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

vi.mock("@/stores/authStore", () => ({
  useAuthStore: (selector: (s: unknown) => unknown) => selector({ isAuthenticated: true }),
}));

vi.mock("@/shared/lib/features", () => ({ FEATURES: { PAYMENTS: true } }));
vi.mock("@/shared/lib/usePageMeta", () => ({ usePageMeta: () => undefined }));
vi.mock("@/features/auth/modals/LoginModal", () => ({ LoginModal: () => null }));
vi.mock("@/features/auth/modals/RegisterModal", () => ({
  RegisterModal: () => null,
}));
vi.mock("@/features/auth/modals/ForgotPasswordModal", () => ({
  ForgotPasswordModal: () => null,
}));
vi.mock("@/features/home/components/LandingNavbar", () => ({
  LandingNavbar: () => null,
}));
vi.mock("@/features/home/components/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/features/home/components/HeroSection", () => ({
  HeroSection: () => null,
}));
vi.mock("@/features/home/components/FaqSection", () => ({
  FaqSection: () => null,
}));
vi.mock("@/features/home/components/FooterCtaSection", () => ({
  FooterCtaSection: () => null,
}));
vi.mock("@/features/home/components/FooterSection", () => ({
  FooterSection: () => null,
}));

function CurrentUrl() {
  const { pathname, search } = useLocation();
  return <div data-testid="url">{`${pathname}${search}`}</div>;
}

describe("Home — pricing for a signed-in visitor", () => {
  it("sends Choose Pro to the plan choice", () => {
    render(
      <MemoryRouter>
        <Home />
        <CurrentUrl />
      </MemoryRouter>,
    );

    expect(document.querySelectorAll("#pricing table")).toHaveLength(1);
    expect(screen.getByTestId("pricing-legal")).toBeVisible();
    fireEvent.click(screen.getByTestId("pricing-pro-cta"));

    expect(screen.getByTestId("url")).toHaveTextContent("/app/settings?choosePlan=1");
  });

  it("still sends the Free CTA to the dashboard", () => {
    render(
      <MemoryRouter>
        <Home />
        <CurrentUrl />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByTestId("pricing-free-cta"));

    expect(screen.getByTestId("url")).toHaveTextContent("/app/jobs");
  });
});
