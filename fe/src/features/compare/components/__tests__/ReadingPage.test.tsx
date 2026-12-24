import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/authStore";
import { ReadingPage } from "../ReadingPage";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "ru", changeLanguage: vi.fn() },
  }),
}));

vi.mock("@/shared/ui/LanguageSwitcher", () => ({
  LanguageSwitcher: () => <div data-testid="lang-switcher" />,
}));

const page = {
  heading: "Cursopus vs Example",
  intro: "An intro.",
  metaTitle: "Cursopus vs Example",
  metaDescription: "A description.",
  faq: [{ question: "Is it good?", answer: "Yes." }],
};

function renderPage(path = "/compare/example") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ReadingPage path={path} page={page} notes={<p>notes</p>}>
        <p>body</p>
      </ReadingPage>
    </MemoryRouter>,
  );
}

describe("ReadingPage", () => {
  beforeEach(() => {
    useAuthStore.setState({ isAuthenticated: false });
    document.documentElement.lang = "ru";
    document.getElementById("compare-page-jsonld")?.remove();
  });

  it("renders inside the themed public shell", () => {
    const { container } = renderPage();
    expect(container.querySelector(".landing")).not.toBeNull();
    expect(screen.getByTestId("landing-footer")).toBeInTheDocument();
  });

  it("keeps the English body under main while the chrome keeps the UI language", () => {
    const { container } = renderPage();
    expect(screen.getByRole("main")).toHaveAttribute("lang", "en");
    expect(document.documentElement.lang).toBe("en");
    const wrappers = container.querySelectorAll("div.contents[lang]");
    expect(wrappers).toHaveLength(2);
    for (const wrapper of wrappers) expect(wrapper).toHaveAttribute("lang", "ru");
  });

  it("links back to the parent page with a 44px target", () => {
    renderPage();
    const back = screen.getByRole("link", { name: /Compare/ });
    expect(back).toHaveAttribute("href", "/compare");
    expect(back.className).toContain("min-h-11");
    expect(back.className).toContain("inline-flex");
  });

  it("emits breadcrumb structured data", () => {
    renderPage();
    const json = JSON.parse(
      document.getElementById("compare-page-jsonld")!.textContent!,
    );
    const breadcrumbs = json["@graph"][0];
    expect(breadcrumbs["@type"]).toBe("BreadcrumbList");
    expect(breadcrumbs.itemListElement.at(-1).item).toBe(
      "https://cursopus.com/compare/example",
    );
  });

  it("offers registration to a signed-out visitor", () => {
    renderPage();
    const cta = screen.getAllByRole("link", {
      name: "Create a Cursopus account",
    })[0];
    expect(cta.getAttribute("href")).toMatch(/^\/register/);
  });
});
