import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PricingSection } from "../PricingSection";

const featuresMock = vi.hoisted(() => ({ FEATURES: { PAYMENTS: false } }));
vi.mock("@/shared/lib/features", () => featuresMock);

const translate = vi.fn((key: string) => key);
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: translate, i18n: { language: "en" } }),
}));

function setup(isAuthenticated = false, payments = false) {
  featuresMock.FEATURES.PAYMENTS = payments;
  const actions = { onRegister: vi.fn(), onGoPlatform: vi.fn(), onChoosePlan: vi.fn() };
  render(
    <MemoryRouter>
      <PricingSection isAuthenticated={isAuthenticated} {...actions} />
    </MemoryRouter>,
  );
  return actions;
}

describe("PricingSection", () => {
  it("compares the plans in seven ordered rows with accessible inclusion labels", () => {
    setup();
    const section = screen.getByRole("region", { name: "home.pricing.title" });
    const table = within(section).getByRole("table");
    expect(table).toHaveAccessibleName("home.pricing.caption");
    const headers = within(table).getAllByRole("columnheader");
    expect(headers).toHaveLength(2);
    expect(headers[0]).toHaveTextContent("$0");
    expect(headers[1]).toHaveTextContent("$24");
    for (const header of headers) expect(header).toHaveAttribute("scope", "col");
    const rows = within(table).getAllByRole("rowheader");
    expect(
      rows.map((header) => {
        expect(header).toHaveAttribute("scope", "row");
        const row = header.closest("tr");
        return [
          row?.dataset.planRow,
          header.textContent,
          ...Array.from(row?.querySelectorAll("td") ?? [], (cell) => cell.textContent),
        ];
      }),
    ).toEqual([
      ["jobs", "home.pricing.rows.jobs", "25", "100"],
      ["board", "home.pricing.rows.board", "✓home.pricing.included", "✓home.pricing.included"],
      ["resumes", "home.pricing.rows.resumes", "1", "10"],
      ["builders", "home.pricing.rows.builders", "2", "10"],
      ["letters", "home.pricing.rows.letters", "1", "10"],
      [
        "credits",
        "home.pricing.rows.credits",
        "home.pricing.freeCredits",
        "home.pricing.proCredits",
      ],
      [
        "assistant",
        "home.pricing.rows.assistant",
        "home.pricing.nohome.pricing.unavailable",
        "✓home.pricing.included",
      ],
    ]);
    expect(within(table).getAllByRole("cell", { name: "home.pricing.included" })).toHaveLength(3);
    expect(within(table).getByRole("cell", { name: "home.pricing.unavailable" })).toBeVisible();
    expect(within(table).getByRole("link")).toHaveAttribute("href", "/docs/mcp");
    expect(translate).toHaveBeenCalledWith("home.pricing.freeCredits", {
      freeCredits: 30,
      freeRuns: 4,
    });
    expect(translate).toHaveBeenCalledWith("home.pricing.proCredits", {
      proCredits: 500,
      proRuns: 70,
    });
  });

  it("shows its own intro by default", () => {
    setup();
    const section = screen.getByRole("region", { name: "home.pricing.title" });
    expect(section).toHaveAttribute("id", "pricing");
    expect(within(section).getByRole("heading", { level: 2 })).toHaveTextContent(
      "home.pricing.title",
    );
    expect(within(section).getByText("home.pricing.subtitle")).toBeVisible();
  });

  it("drops its intro and takes its name from the page heading when asked", () => {
    render(
      <MemoryRouter>
        <h1 id="page-title">Pricing page</h1>
        <PricingSection
          showIntro={false}
          labelledBy="page-title"
          isAuthenticated={false}
          onRegister={vi.fn()}
          onGoPlatform={vi.fn()}
          onChoosePlan={vi.fn()}
        />
      </MemoryRouter>,
    );
    const section = screen.getByRole("region", { name: "Pricing page" });
    expect(section).toHaveAttribute("id", "pricing");
    expect(within(section).queryByRole("heading")).toBeNull();
    expect(screen.queryByText("home.pricing.title")).toBeNull();
    expect(screen.queryByText("home.pricing.subtitle")).toBeNull();
    expect(within(section).getByRole("table")).toHaveAccessibleName("home.pricing.caption");
  });

  it("keeps table roles explicit for the stacked mobile layout", () => {
    setup();
    const table = screen.getByRole("table");
    expect(table).toHaveAttribute("role", "table");
    for (const row of within(table).getAllByRole("row")) {
      expect(row).toHaveAttribute("role", "row");
      expect(row.children).toHaveLength(3);
    }
    for (const header of within(table).getAllByRole("rowheader")) {
      expect(header).toHaveAttribute("role", "rowheader");
    }
    expect(within(table).getAllByRole("cell")).toHaveLength(15);
  });

  it("discloses costs separately from the visible saved-copy and legal notes", () => {
    setup();
    const details = screen.getByTestId("pricing-credits");
    expect(details.tagName).toBe("DETAILS");
    expect(details.querySelector("summary")).toHaveTextContent("home.pricing.creditsTitle");
    expect(within(details).getByText("home.pricing.creditsBody")).not.toBeVisible();
    expect(translate).toHaveBeenCalledWith("home.pricing.creditsBody", {
      tailoring: 7,
      coverLetter: 5,
      match: 5,
      interviewPlan: 8,
      practiceFeedback: 3,
      jobParsing: 2,
    });
    for (const key of ["copyLimit", "comparison"]) {
      const note = screen.getByText(`home.pricing.${key}`);
      expect(note).toBeVisible();
      expect(note.closest("details")).toBeNull();
    }
    expect(screen.getByRole("link", { name: "home.footer.refund" })).toHaveAttribute(
      "href",
      "/refund",
    );
  });

  it.each([
    [false, false],
    [false, true],
    [true, false],
    [true, true],
  ])("routes both actions for signed in=%s and payments=%s", (signedIn, payments) => {
    const { onRegister, onGoPlatform, onChoosePlan } = setup(signedIn, payments);
    const pro = screen.getByTestId("pricing-pro-cta");
    expect(pro).toHaveTextContent(payments ? "home.pricing.proCta" : "home.pricing.comingSoon");
    if (payments) expect(pro).toBeEnabled();
    else expect(pro).toBeDisabled();
    fireEvent.click(pro);
    expect(onRegister).toHaveBeenCalledTimes(Number(payments && !signedIn));
    expect(onChoosePlan).toHaveBeenCalledTimes(Number(payments && signedIn));
    expect(onGoPlatform).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "home.pricing.freeCta" }));
    expect(onRegister).toHaveBeenCalledTimes(signedIn ? 0 : 1 + Number(payments));
    expect(onGoPlatform).toHaveBeenCalledTimes(Number(signedIn));
    expect(onChoosePlan).toHaveBeenCalledTimes(Number(payments && signedIn));
  });
});
