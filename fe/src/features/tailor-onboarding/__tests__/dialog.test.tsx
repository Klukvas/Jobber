import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { AICreditConfirmation } from "@/features/subscription/components/AICreditConfirmation";
import { confirmAIAction } from "@/shared/lib/aiCredits";
import { ApiError } from "@/services/api";
import { TailorOnboardingDialog } from "../TailorOnboardingDialog";
import { onboardingStore } from "../useTailorOnboarding";

const api = vi.hoisted(() => ({
  list: vi.fn(),
  importFromText: vi.fn(),
  importFromPDF: vi.fn(),
  create: vi.fn(),
}));
vi.mock("@/services/resumeBuilderService", () => ({
  resumeBuilderService: api,
}));
vi.mock("@/services/jobsService", () => ({ jobsService: api }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
function Location() {
  const location = useLocation();
  return (
    <output>
      {location.pathname}
      {location.search}
    </output>
  );
}
const store = onboardingStore("one");
function mount() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  client.setQueryData(["features", "ai"], { available: true });
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TailorOnboardingDialog userId="one" unavailable={false} />
        <AICreditConfirmation />
        <Location />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, client, user: userEvent.setup() };
}
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  api.list.mockResolvedValue([]);
  api.importFromText.mockResolvedValue({ id: "builder" });
  api.importFromPDF.mockResolvedValue({ id: "builder" });
  api.create.mockResolvedValue({ id: "job" });
});

it("persists the import before refreshing the list, then creates the job and hands off by source alone", async () => {
  const { client, user } = mount();
  await user.type(
    await screen.findByLabelText("resumeBuilder.import.resumeText"),
    "My resume",
  );
  let release!: () => void;
  vi.spyOn(client, "invalidateQueries").mockImplementation(async (filters) => {
    if (filters?.queryKey?.[0] === "resume-builders")
      await new Promise<void>((resolve) => {
        release = resolve;
      });
  });
  await user.click(screen.getByText("tailorOnboarding.continue"));
  expect(store.read()).toMatchObject({ step: 1, builderId: "builder" });
  expect(screen.getByText("resumeBuilder.import.importing")).toBeDisabled();
  await act(async () => release());
  const description = await screen.findByLabelText("tailorOnboarding.jobText");
  await user.type(description, "Engineer{enter}Build things");
  expect(screen.getByLabelText("tailorOnboarding.jobTitle")).toHaveValue(
    "Engineer",
  );
  await user.type(
    screen.getByLabelText("tailorOnboarding.url"),
    "https://example.org/job",
  );
  await user.click(screen.getByText("tailorOnboarding.continue"));
  expect(api.create).toHaveBeenCalledExactlyOnceWith({
    title: "Engineer",
    description: "Engineer\nBuild things",
    url: "https://example.org/job",
  });
  expect(store.read()).toMatchObject({
    jobId: "job",
    builderId: "builder",
    status: "handedOff",
  });
  expect(
    screen.getByText("/app/jobs/job?tailoringSource=builder"),
  ).toBeVisible();
});

it("resumes a created job without a second create or import", async () => {
  store.selectResume("builder");
  store.createdJob("job");
  const { user } = mount();
  await user.click(screen.getByText("tailorOnboarding.continue"));
  expect(
    screen.getByText("/app/jobs/job?tailoringSource=builder"),
  ).toBeVisible();
  expect(api.create).not.toHaveBeenCalled();
  expect(api.importFromText).not.toHaveBeenCalled();
});

it("imports a PDF and restores the job form on reload", async () => {
  const { user, unmount } = mount();
  await user.click(
    await screen.findByRole("button", {
      name: "resumeBuilder.import.uploadPdf",
    }),
  );
  await user.upload(
    screen.getByLabelText("resumeBuilder.import.uploadPdf"),
    new File(["pdf"], "resume.pdf", { type: "application/pdf" }),
  );
  await user.click(screen.getByText("tailorOnboarding.continue"));
  await screen.findByLabelText("tailorOnboarding.jobText");
  unmount();
  mount();
  expect(screen.getByLabelText("tailorOnboarding.jobText")).toBeVisible();
  expect(api.importFromPDF).toHaveBeenCalledOnce();
});

it("offers the existing builder after an import limit error", async () => {
  api.list
    .mockResolvedValueOnce([])
    .mockResolvedValue([{ id: "existing", title: "Work resume" }]);
  api.importFromText.mockRejectedValue(
    new ApiError("limit", "PLAN_LIMIT_REACHED", 403),
  );
  const { user } = mount();
  await user.type(
    await screen.findByLabelText("resumeBuilder.import.resumeText"),
    "My resume",
  );
  await user.click(screen.getByText("tailorOnboarding.continue"));
  await screen.findByRole("radio", { name: "Work resume" });
  expect(screen.getByText("tailorOnboarding.limit")).toBeVisible();
  await user.click(screen.getByText("tailorOnboarding.continue"));
  expect(store.read().builderId).toBe("existing");
});

it.each(["CREDIT_UNAVAILABLE", "AI_BUDGET_REACHED", "AI_UNAVAILABLE"])(
  "closes blocked import %s as skipped",
  async (code) => {
    api.importFromText.mockRejectedValue(new ApiError("blocked", code, 403));
    const { user } = mount();
    await user.type(
      await screen.findByLabelText("resumeBuilder.import.resumeText"),
      "My resume",
    );
    await user.click(screen.getByText("tailorOnboarding.continue"));
    await user.click(
      await screen.findByRole("button", { name: "common.close" }),
    );
    expect(store.read().status).toBe("skipped");
  },
);

it("names the dialog and confirms Escape without losing the resume draft", async () => {
  const { user } = mount();
  expect(
    screen.getByRole("dialog", { name: "tailorOnboarding.resume" }),
  ).toBeVisible();
  await user.type(
    await screen.findByLabelText("resumeBuilder.import.resumeText"),
    "Keep this draft",
  );
  await user.keyboard("{Escape}");
  await screen.findByRole("dialog", { name: "tailorOnboarding.confirm" });
  await user.click(screen.getByText("common.cancel"));
  expect(screen.getByLabelText("resumeBuilder.import.resumeText")).toHaveValue(
    "Keep this draft",
  );
  await user.keyboard("{Escape}");
  await user.click(screen.getByText("tailorOnboarding.skip"));
  await waitFor(() => expect(store.read().status).toBe("skipped"));
});

it("keeps the setup form open when Escape cancels the credit confirmation above it", async () => {
  api.importFromText.mockImplementation(async (_input, options) => {
    await confirmAIAction("resume-builder/import/text", options.consentSignal);
    return { id: "builder" };
  });
  const { user } = mount();
  await user.type(
    await screen.findByLabelText("resumeBuilder.import.resumeText"),
    "My resume",
  );
  await user.click(screen.getByText("tailorOnboarding.continue"));
  await screen.findByRole("dialog", { name: "credits.confirmTitle" });
  await user.keyboard("{Escape}");
  expect(
    screen.queryByRole("dialog", { name: "credits.confirmTitle" }),
  ).toBeNull();
  expect(
    screen.getByRole("dialog", { name: "tailorOnboarding.resume" }),
  ).toBeVisible();
  expect(screen.getByLabelText("resumeBuilder.import.resumeText")).toHaveValue(
    "My resume",
  );
  expect(store.read()).toEqual({ status: "active", step: 1 });
});
