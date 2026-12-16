import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import { useAuthStore } from "@/stores/authStore";
import { OnboardingGate } from "../OnboardingGate";
import { onboardingStore } from "@/features/tailor-onboarding/useTailorOnboarding";

const api = vi.hoisted(() => ({ list: vi.fn(), ai: vi.fn() }));
vi.mock("@/services/jobsService", () => ({ jobsService: { list: api.list } }));
vi.mock("@/services/api", () => ({ apiClient: { get: api.ai } }));
vi.mock("../WelcomeWizard", () => ({
  WelcomeWizard: ({ open }: { open: boolean }) => open && <p>Legacy tour</p>,
}));
vi.mock("@/features/tailor-onboarding/TailorOnboardingDialog", () => ({
  TailorOnboardingDialog: () => <p>Resume setup</p>,
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.clearAllMocks();
  api.list.mockResolvedValue({ pagination: { total: 0 } });
  api.ai.mockResolvedValue({ available: true });
});

function mount(date = "2026-12-16T00:00:00Z", checkout = false) {
  useAuthStore.setState({
    user: { id: "user", created_at: date, name: "", email: "", locale: "en" },
    isAuthenticated: true,
  });
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter>
        <OnboardingGate checkout={checkout} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it("completes the legacy tour only after confirming eligibility", async () => {
  mount();
  expect(screen.queryByText("Legacy tour")).toBeNull();
  await screen.findByText("Resume setup");
  expect(localStorage.getItem("jobber-onboarding-completed")).toBe("true");
  expect(api.list).toHaveBeenCalledWith(
    { limit: 1, status: "all" },
    expect.anything(),
  );
});

it.each(["2026-12-15T23:59:59Z", "invalid"])(
  "preserves the original tour for %s",
  (date) => {
    mount(date);
    expect(screen.getByText("Legacy tour")).toBeVisible();
    expect(api.list).not.toHaveBeenCalled();
  },
);

it.each([
  [1, true],
  [0, false],
])(
  "excludes accounts with %i jobs and available=%s",
  async (total, available) => {
    api.list.mockResolvedValue({ pagination: { total } });
    api.ai.mockResolvedValue({ available });
    mount();
    await screen.findByText("Legacy tour");
    expect(localStorage.getItem("jobber-onboarding-completed")).toBeNull();
    expect(onboardingStore("user").snapshot()).toBeNull();
  },
);

it.each(["skipped", "done"] as const)(
  "keeps %s setup closed",
  async (status) => {
    const store = onboardingStore("user");
    store.selectResume("builder");
    store.createdJob("job");
    if (status === "done") store.markDone();
    else store.skip();
    mount();
    expect(screen.queryByText("Resume setup")).toBeNull();
    expect(api.list).not.toHaveBeenCalled();
  },
);

it("leaves checkout in control", async () => {
  mount(undefined, true);
  await waitFor(() => expect(api.ai).not.toHaveBeenCalled());
  expect(screen.queryByText("Resume setup")).toBeNull();
});
