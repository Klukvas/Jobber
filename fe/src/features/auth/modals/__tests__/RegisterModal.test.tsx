import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { takeLoginEmail } from "../../loginPrefill";
import { RegisterModal } from "../RegisterModal";

const auth = vi.hoisted(() => ({
  register: vi.fn(),
  verifyEmail: vi.fn(),
  login: vi.fn(),
}));
const trackers = vi.hoisted(() => ({ ga: vi.fn(), posthog: vi.fn() }));
const attribution = {
  utm_source: "reddit",
  utm_medium: "social",
  utm_campaign: "launch",
  ref: "jobs",
  landing_path: "/pricing",
  referrer_host: "reddit.com",
};

vi.mock("@/services/authService", () => ({ authService: auth }));
vi.mock("@/shared/lib/attribution", () => ({ getAttribution: () => attribution }));
vi.mock("@/shared/lib/consent", () => ({ getStoredConsent: () => "accepted" }));
vi.mock("@/shared/lib/gtag", () => ({ trackGA4Event: trackers.ga }));
vi.mock("@/shared/lib/posthog", () => ({ trackPostHogEvent: trackers.posthog }));
vi.mock("@/stores/authStore", () => ({ useAuthStore: () => vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
}));

const email = "reader@example.org";
const password = "examplepassword";

beforeEach(() => {
  vi.clearAllMocks();
  auth.register.mockResolvedValue({});
  auth.verifyEmail.mockResolvedValue({});
  auth.login.mockResolvedValue({ user: { email } });
});

afterEach(() => {
  localStorage.removeItem(`resend_block_verify_${email}`);
  sessionStorage.clear();
});

function renderRegister(client = new QueryClient()) {
  const user = userEvent.setup();
  const onSwitchToLogin = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <RegisterModal open onOpenChange={vi.fn()} onSwitchToLogin={onSwitchToLogin} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { user, onSwitchToLogin };
}

async function register(client?: QueryClient) {
  const { user } = renderRegister(client);
  await user.type(screen.getByLabelText("auth.email"), email);
  await user.type(screen.getByLabelText("auth.password"), password);
  await user.click(screen.getByRole("button", { name: "auth.register" }));
  await screen.findByLabelText("auth.verificationCode");
  return user;
}

async function expectPasswordCleared(client: QueryClient) {
  await waitFor(() => {
    for (const mutation of client.getMutationCache().getAll()) {
      expect(mutation.state.variables).not.toHaveProperty("password");
    }
  });
}

async function verify(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("auth.verificationCode"), "123456");
  await user.click(screen.getByRole("button", { name: "auth.verifyCode" }));
}

it("sends attribution with registration and tracks each conversion once at its own step", async () => {
  const client = new QueryClient();
  const user = await register(client);
  expect(auth.register.mock.calls[0][0]).toMatchObject({ email, attribution });
  for (const tracker of Object.values(trackers)) {
    expect(tracker.mock.calls).toEqual([["sign_up", { method: "email" }, false]]);
  }

  await verify(user);
  await waitFor(() => expect(auth.login).toHaveBeenCalledOnce());
  expect(auth.login.mock.calls[0][0]).toEqual({ email, password });
  await expectPasswordCleared(client);
  for (const tracker of Object.values(trackers)) {
    expect(tracker.mock.calls).toEqual([
      ["sign_up", { method: "email" }, false],
      ["email_verified", {}, false],
    ]);
  }
});

it.each([
  [email, email],
  ["incomplete", undefined],
])("switches to login before submission with typed email %s", async (typed, expected) => {
  const { user, onSwitchToLogin } = renderRegister();
  await user.type(screen.getByLabelText("auth.email"), typed);
  await user.click(screen.getByRole("button", { name: "auth.login" }));
  expect(onSwitchToLogin).toHaveBeenCalledOnce();
  expect(takeLoginEmail()).toBe(expected);
});

it("starts registration on cooldown and carries the submitted email back to login", async () => {
  const user = await register();
  expect(screen.getByRole("button", { name: "auth.resendCodeCooldown" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "auth.backToLogin" }));
  expect(takeLoginEmail()).toBe(email);
});

it("reads the resend block for the submitted address when the code step opens", async () => {
  localStorage.setItem(`resend_block_verify_${email}`, String(Date.now() + 60_000));
  await register();
  expect(screen.getByText("auth.resendLimitReached")).toBeInTheDocument();
});

it("reports a failed automatic login without asking for a used code again", async () => {
  auth.login.mockRejectedValueOnce({ status: 429, code: "UNKNOWN_ERROR" });
  const client = new QueryClient();
  const user = await register(client);
  await verify(user);

  expect(await screen.findByRole("alert")).toHaveTextContent("auth.rateLimited");
  expect(screen.getByRole("heading")).toHaveTextContent("auth.emailVerified");
  expect(screen.getByRole("button", { name: "auth.login" })).toBeEnabled();
  expect(screen.queryByLabelText("auth.verificationCode")).not.toBeInTheDocument();
  await expectPasswordCleared(client);
  await user.click(screen.getByRole("button", { name: "auth.login" }));
  expect(takeLoginEmail()).toBe(email);
});

it("keeps the code step open on a network failure during verification", async () => {
  auth.verifyEmail.mockRejectedValueOnce({ status: 0, code: "NETWORK_ERROR" });
  const user = await register();
  await verify(user);

  expect(await screen.findByRole("alert")).toHaveTextContent("auth.networkError");
  expect(screen.getByLabelText("auth.verificationCode")).toHaveValue("123456");
  expect(auth.login).not.toHaveBeenCalled();
  expect(trackers.ga).toHaveBeenCalledOnce();
});
