import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { apiClient, ApiError } from "@/services/api";
import { adminService, type AdminDetail } from "@/services/adminService";
import { useAuthStore } from "@/stores/authStore";
import {
  adminKeys,
  bindAdminClient,
  currentAdminRequest,
} from "@/shared/lib/adminCapability";
import { useAdminAccess } from "@/shared/hooks/useAdminAccess";
import i18n from "@/shared/lib/i18n";
import AdminPage from "../Admin";

vi.mock("@/services/api", async (original) => ({
  ...(await original<typeof import("@/services/api")>()),
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));
const actor = {
  id: "actor-a",
  email: "admin@example.com",
  name: "Operator",
  locale: "en",
  created_at: "2026-10-29",
};
const target = {
  ...actor,
  id: "target",
  name: "Protected name",
  email: "target@example.com",
  email_verified: true,
  is_test: false,
  provider_plan: "free",
  provider_status: "free",
  manual_until: null,
};
const detail: AdminDetail = {
  user: target,
  effective_plan: "free",
  provider_subscription_id: null,
  provider_account_id: null,
  provider_cancel_at: null,
  provider_period_end: null,
  manual_grants: [],
};
const list = { users: [target], total: 50, page: 1, limit: 20 };
const cohorts = { totals: [], weekly: [] };
const stats = {
  total_users: 50,
  registrations_7_days: 7,
  registrations_30_days: 30,
  daily_registrations: [{ date: "2026-10-29", count: 7 }],
  days: 30,
  include_test: false,
  timezone: "Europe/Kyiv",
  as_of: "2026-10-29T10:00:00Z",
};
const forbidden = () => new ApiError("Forbidden", "FORBIDDEN", 403);
function deferred<T>() {
  let resolve: (value: T) => void = () => {
    throw new Error("Not initialized");
  };
  let reject: (error: unknown) => void = () => {
    throw new Error("Not initialized");
  };
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
let client: QueryClient;
let unbind: () => void;
function Nav() {
  const access = useAdminAccess();
  return access.data?.allowed && access.isFetchedAfterMount && !access.isError ? (
    <nav aria-label="Admin navigation">Admin link</nav>
  ) : null;
}
function setup() {
  return render(
    <MemoryRouter><QueryClientProvider client={client}>
      <Nav />
      <AdminPage />
    </QueryClientProvider></MemoryRouter>,
  );
}
beforeEach(async () => {
  vi.resetAllMocks();
  await i18n.changeLanguage("en");
  useAuthStore.setState({ user: null, isAuthenticated: false });
  useAuthStore.setState({ user: actor, isAuthenticated: true });
  client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });
  unbind = bindAdminClient(client);
  vi.mocked(apiClient.get).mockImplementation(async (url) =>
    url.startsWith("admin/cohorts?") ? Promise.resolve(cohorts) : url.startsWith("admin/stats?")
      ? Promise.resolve(stats)
      : url === "admin/access"
        ? { allowed: true }
        : url.includes("?")
          ? list
          : detail,
  );
  vi.mocked(apiClient.patch).mockResolvedValue({ saved: true });
  vi.mocked(apiClient.post).mockResolvedValue({ saved: true });
});
afterEach(() => {
  cleanup();
  unbind();
  client.clear();
  focusManager.setFocused(undefined);
  onlineManager.setOnline(true);
  vi.useRealTimers();
});
async function selectTarget() {
  await userEvent.click(
    await screen.findByRole("button", { name: /Protected name/ }),
  );
  await screen.findByRole("button", { name: "Save profile" });
}
function expectNoProtectedData() {
  expect(
    client
      .getQueriesData({
        predicate: (query) =>
          ["admin-user", "admin-users", "admin-stats"].includes(
            String(query.queryKey[0]),
          ),
      })
      .every(([, data]) => data === undefined),
  ).toBe(true);
}

describe("admin capability boundary", () => {
  it.each([
    ["persistent navigation", false],
    ["persistent navigation", true],
    ["immediate remount", false],
    ["immediate remount", true],
  ] as const)(
    "waits for a post-mount check with %s before applying allowed:%s",
    async (scenario, allowed) => {
      const view =
        scenario === "persistent navigation"
          ? render(
              <QueryClientProvider client={client}>
                <MemoryRouter initialEntries={["/admin"]}>
                  <Nav />
                  <Link to="/resumes">Go to resumes</Link>
                  <Link to="/admin">Go to administration</Link>
                  <Routes>
                    <Route path="/admin" element={<AdminPage />} />
                    <Route path="/resumes" element={<h1>Resumes</h1>} />
                  </Routes>
                </MemoryRouter>
              </QueryClientProvider>,
            )
          : setup();
      await screen.findByRole("button", { name: /Protected name/ });
      await screen.findByRole("heading", { name: "Registration overview" });
      const recheck = deferred<{ allowed: boolean }>();
      vi.mocked(apiClient.get)
        .mockClear()
        .mockImplementation((url) =>
          url === "admin/access"
            ? recheck.promise
            : Promise.resolve(url.startsWith("admin/cohorts?") ? cohorts : url.startsWith("admin/stats?") ? stats : list),
        );

      if (scenario === "persistent navigation") {
        fireEvent.click(screen.getByRole("link", { name: "Go to resumes" }));
        expect(
          screen.getByRole("heading", { name: "Resumes" }),
        ).toBeInTheDocument();
        expect(screen.getByRole("navigation")).toBeInTheDocument();
        fireEvent.click(
          screen.getByRole("link", { name: "Go to administration" }),
        );
      } else {
        view.unmount();
        // Remount synchronously, before gcTime:0 can collect the inactive query.
        setup();
        expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
      }

      expect(screen.queryByText("Protected name")).not.toBeInTheDocument();
      expect(
        screen.getByRole("status", { name: "Checking administrator access" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: "Registration overview" }),
      ).not.toBeInTheDocument();
      expect(apiClient.get).toHaveBeenCalledTimes(1);
      expect(apiClient.get).toHaveBeenCalledWith("admin/access", expect.anything());

      await act(async () => recheck.resolve({ allowed }));
      if (allowed) {
        await screen.findByRole("button", { name: /Protected name/ });
        expect(
          screen.getByRole("heading", { name: "Registration overview" }),
        ).toBeInTheDocument();
        expect(screen.getByRole("navigation")).toBeInTheDocument();
      } else {
        await screen.findByRole("heading", {
          name: "Administrator access required",
        });
        expect(screen.queryByText("Protected name")).not.toBeInTheDocument();
        expect(
          screen.queryByRole("heading", { name: "Registration overview" }),
        ).not.toBeInTheDocument();
        expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
        expectNoProtectedData();
      }
    },
  );
  it.each([0, 60_000])(
    "hides cached navigation and protected data on remount after %s ms until access is rechecked",
    async (elapsed) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      setup();
      await screen.findByRole("button", { name: /Protected name/ });
      expect(screen.getByRole("navigation")).toBeInTheDocument();
      const accessKey = adminKeys.access(currentAdminRequest());
      cleanup();
      // Let the inactive capability expire while protected queries remain cached.
      await new Promise((resolve) => setTimeout(resolve, 10));
      vi.setSystemTime(Date.now() + elapsed);
      const recheck = deferred<{ allowed: boolean }>();
      vi.mocked(apiClient.get).mockImplementation((url) =>
        url === "admin/access"
          ? recheck.promise
          : Promise.resolve(url.startsWith("admin/cohorts?") ? cohorts : url.startsWith("admin/stats?") ? stats : list),
      );
      setup();
      await waitFor(() =>
        expect(client.getQueryState(accessKey)?.fetchStatus).toBe("fetching"),
      );
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
      expect(screen.queryByText("Protected name")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("heading", { name: "Registration overview" }),
      ).not.toBeInTheDocument();
      await act(async () => recheck.resolve({ allowed: false }));
      await screen.findByRole("heading", { name: "Administrator access required" });
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
      expect(screen.queryByText("Protected name")).not.toBeInTheDocument();
      expectNoProtectedData();
    },
  );
  it("keeps a negative capability successful and stops automatic probes until explicit recovery", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    vi.mocked(apiClient.get).mockResolvedValue({ allowed: false });
    setup();
    await screen.findByRole("heading", { name: "Administrator access required" });
    const accessKey = adminKeys.access(currentAdminRequest());
    await waitFor(() =>
      expect(client.getQueryState(accessKey)?.status).toBe("success"),
    );
    expect(client.getQueryState(accessKey)?.error).toBeNull();
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(90_100);
    });
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    cleanup();
    setup();
    await screen.findByRole("heading", { name: "Administrator access required" });
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    vi.mocked(apiClient.get).mockImplementation(async (url) =>
      url === "admin/access"
        ? { allowed: true }
        : url.startsWith("admin/cohorts?") ? cohorts : url.startsWith("admin/stats?") ? stats : list,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Check access again" }),
    );
    await screen.findByRole("button", { name: /Protected name/ });
    expect(screen.getByRole("navigation")).toBeInTheDocument();
    expect(
      vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "admin/access"),
    ).toHaveLength(2);
  });
  it.each(["other actor", "same actor relogin"])(
    "clears negative capability after %s",
    async (switchKind) => {
      vi.mocked(apiClient.get).mockResolvedValue({ allowed: false });
      setup();
      await screen.findByRole("heading", { name: "Administrator access required" });
      const oldKey = adminKeys.access(currentAdminRequest());
      vi.mocked(apiClient.get).mockImplementation(async (url) =>
        url === "admin/access"
          ? { allowed: true }
          : url.startsWith("admin/cohorts?") ? cohorts : url.startsWith("admin/stats?") ? stats : list,
      );
      await act(async () => {
        if (switchKind === "same actor relogin") {
          useAuthStore.setState({ user: null, isAuthenticated: false });
          useAuthStore.setState({ user: actor, isAuthenticated: true });
        } else useAuthStore.setState({ user: { ...actor, id: "actor-b" } });
      });
      await screen.findByRole("button", { name: /Protected name/ });
      expect(client.getQueryData(oldKey)).toBeUndefined();
      expect(screen.getByRole("navigation")).toBeInTheDocument();
      expect(
        vi.mocked(apiClient.get).mock.calls.filter(([url]) => url === "admin/access"),
      ).toHaveLength(2);
    },
  );
  it("keeps the clicked test-account value when an offline mutation resumes after a detail refresh", async () => {
    setup();
    await selectTarget();
    onlineManager.setOnline(false);
    fireEvent.click(
      screen.getByRole("button", { name: "Mark as test account" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled(),
    );
    await act(async () => {
      client.setQueryData(adminKeys.detail(currentAdminRequest(), target.id), {
        ...detail,
        user: { ...target, is_test: true },
      });
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Saving…" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    expect(apiClient.patch).not.toHaveBeenCalled();
    await act(async () => {
      onlineManager.setOnline(true);
    });
    await waitFor(() =>
      expect(apiClient.patch).toHaveBeenCalledWith(
        "admin/users/target/test-account",
        { is_test: true },
      ),
    );
  });
  it.each([401, 403])(
    "clears statistics and every protected surface on metric %s",
    async (status) => {
      setup();
      await selectTarget();
      const oldScope = currentAdminRequest();
      expect(
        client.getQueryCache().findAll({ queryKey: adminKeys.stats(oldScope) }),
      ).toHaveLength(2);
      vi.mocked(apiClient.get).mockRejectedValue(
        new ApiError("Denied", "DENIED", status),
      );
      await act(async () => {
        await client.refetchQueries({ queryKey: ["admin-stats"] });
      });
      await screen.findByRole("heading", {
        name: "Administrator access required",
      });
      expectNoProtectedData();
      expect(
        screen.queryByRole("heading", { name: "Registration overview" }),
      ).not.toBeInTheDocument();
    },
  );
  it("fences metric responses while concurrent test flag writes settle", async () => {
    const old = deferred<typeof stats>();
    vi.mocked(apiClient.get).mockReturnValueOnce(old.promise);
    const read = adminService.stats(30, false).catch((error: unknown) => error);
    const first = deferred<{ saved: boolean; is_test: boolean }>();
    const second = deferred<{ saved: boolean; is_test: boolean }>();
    vi.mocked(apiClient.patch)
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const a = adminService.setTest("a", true),
      b = adminService.setTest("b", true);
    expect(currentAdminRequest().statsUpdates).toBe(2);
    old.resolve(stats);
    expect(await read).toHaveProperty("name", "AbortError");
    first.resolve({ saved: true, is_test: true });
    await a;
    expect(currentAdminRequest().statsUpdates).toBe(1);
    await expect(adminService.stats(7, true)).rejects.toHaveProperty(
      "name",
      "AbortError",
    );
    second.resolve({ saved: true, is_test: true });
    await b;
    expect(currentAdminRequest().statsUpdates).toBe(0);
    vi.mocked(apiClient.get).mockResolvedValue({ ...stats, total_users: 48 });
    expect(await adminService.stats(30, false)).toHaveProperty(
      "total_users",
      48,
    );
  });
  it.each(["success", "denial"])(
    "discards old-session statistics %s after switching accounts",
    async (outcome) => {
      const pending = deferred<typeof stats>();
      vi.mocked(apiClient.get).mockReturnValueOnce(pending.promise);
      const read = adminService
        .stats(30, false)
        .catch((error: unknown) => error);
      const oldScope = currentAdminRequest();
      client.setQueryData([...adminKeys.stats(oldScope), 30, false], stats);
      useAuthStore.setState({ user: { ...actor, id: "actor-b" } });
      expect(
        client.getQueryCache().findAll({ queryKey: ["admin-stats"] }),
      ).toHaveLength(0);
      if (outcome === "success") pending.resolve(stats);
      else pending.reject(forbidden());
      const result = await read;
      expect(result).toHaveProperty(
        outcome === "success" ? "name" : "status",
        outcome === "success" ? "AbortError" : 403,
      );
      expect(currentAdminRequest().denied).toBe(false);
    },
  );
  it("unlocks metrics after a denied flag write and explicit access recovery", async () => {
    vi.mocked(apiClient.patch).mockRejectedValue(forbidden());
    await expect(adminService.setTest(target.id, true)).rejects.toHaveProperty(
      "status",
      403,
    );
    expect(currentAdminRequest().statsUpdates).toBe(0);
    expect(currentAdminRequest().denied).toBe(true);
    await adminService.access();
    expect(await adminService.stats(30, false)).toHaveProperty(
      "total_users",
      50,
    );
  });
  it.each([401, 403])(
    "removes cached list, details, actions and navigation after final mutation %s",
    async (status) => {
      setup();
      await selectTarget();
      vi.mocked(apiClient.patch).mockRejectedValue(
        new ApiError("Denied", "DENIED", status),
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Save profile" }),
      );
      await screen.findByRole("heading", {
        name: "Administrator access required",
      });
      expect(screen.queryByText("Protected name")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Save profile" }),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Grant manual Pro access" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
      expectNoProtectedData();
      expect(
        client.getQueryCache().findAll({
          predicate: (query) =>
            ["admin-user", "admin-users", "admin-stats"].includes(
              String(query.queryKey[0]),
            ),
        }),
      ).toHaveLength(0);
      expect(useAuthStore.getState().isAuthenticated).toBe(true);
    },
  );
  it("denies cached detail and nav after list denial and discards concurrent detail and access successes", async () => {
    setup();
    await selectTarget();
    const pendingDetail = deferred<AdminDetail>();
    const pendingAccess = deferred<{ allowed: boolean }>();
    vi.mocked(apiClient.get).mockImplementation((url) =>
      url.startsWith("admin/cohorts?") ? Promise.resolve(cohorts) : url.startsWith("admin/stats?")
        ? Promise.resolve(stats)
        : url === "admin/access"
          ? pendingAccess.promise
          : url.includes("?")
            ? Promise.reject(forbidden())
            : pendingDetail.promise,
    );
    const detailRead = client.refetchQueries({
      queryKey: adminKeys.detail(currentAdminRequest(), target.id),
    });
    const accessRead = client.refetchQueries({ queryKey: ["admin-access"] });
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search users by name or email" }),
      "new",
    );
    await userEvent.click(screen.getByRole("button", { name: "Search" }));
    await screen.findByRole("heading", {
      name: "Administrator access required",
    });
    await act(async () => {
      pendingDetail.resolve(detail);
      pendingAccess.resolve({ allowed: true });
      await Promise.all([detailRead, accessRead]);
    });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expectNoProtectedData();
    // A fresh explicit probe can restore capability after server permission returns.
    vi.mocked(apiClient.get).mockImplementation(async (url) =>
      url.startsWith("admin/cohorts?") ? Promise.resolve(cohorts) : url.startsWith("admin/stats?")
        ? Promise.resolve(stats)
        : url === "admin/access"
          ? { allowed: true }
          : list,
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Check access again" }),
    );
    await screen.findByRole("button", { name: /Protected name/ });
  });
  it("evicts cached detail on detail refetch denial, including standalone observers", async () => {
    setup();
    await selectTarget();
    vi.mocked(apiClient.get).mockRejectedValue(forbidden());
    await act(async () => {
      await client.refetchQueries({
        queryKey: adminKeys.detail(currentAdminRequest(), target.id),
      });
    });
    await screen.findByRole("heading", {
      name: "Administrator access required",
    });
    expect(
      screen.queryByRole("button", { name: "Save profile" }),
    ).not.toBeInTheDocument();
    expectNoProtectedData();
  });
  it.each([
    ["success", "other actor"],
    ["denial", "other actor"],
    ["success", "same actor relogin"],
    ["denial", "same actor relogin"],
  ])("ignores old actor %s after %s", async (outcome, switchKind) => {
    const pending = deferred<AdminDetail>();
    vi.mocked(apiClient.get).mockReturnValueOnce(pending.promise);
    const oldRequest = adminService
      .detail(target.id)
      .catch((error: unknown) => error);
    const oldScope = currentAdminRequest();
    client.setQueryData(adminKeys.detail(oldScope, target.id), detail);
    if (switchKind === "same actor relogin") {
      useAuthStore.setState({ user: null, isAuthenticated: false });
      useAuthStore.setState({ user: actor, isAuthenticated: true });
    } else useAuthStore.setState({ user: { ...actor, id: "actor-b" } });
    expect(
      client
        .getQueryCache()
        .findAll({ predicate: (query) => query.queryKey[0] === "admin-user" }),
    ).toHaveLength(0);
    await adminService.access();
    if (outcome === "success") pending.resolve(detail);
    else pending.reject(forbidden());
    const result = await oldRequest;
    expect(result).toBeDefined();
    if (outcome === "success")
      expect(result).toHaveProperty("name", "AbortError");
    else expect(result).toHaveProperty("status", 403);
    expect(currentAdminRequest().denied).toBe(false);
    expect(
      client.getQueryData(adminKeys.detail(oldScope, target.id)),
    ).toBeUndefined();
    useAuthStore.setState({ user: actor });
    expect(currentAdminRequest().session).not.toBe(oldScope.session);
    expect(currentAdminRequest().denied).toBe(false);
  });
  it("does not run mutation success invalidations from an old actor", async () => {
    setup();
    await selectTarget();
    const pending = deferred<unknown>();
    vi.mocked(apiClient.patch).mockReturnValue(pending.promise);
    await userEvent.click(screen.getByRole("button", { name: "Save profile" }));
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await act(async () => {
      useAuthStore.setState({ user: { ...actor, id: "actor-b" } });
      pending.resolve({ saved: true });
    });
    await waitFor(() => expect(currentAdminRequest().actor).toBe("actor-b"));
    expect(invalidate).not.toHaveBeenCalled();
  });
  it("revalidates access on focus despite the application default", async () => {
    setup();
    await screen.findByRole("button", { name: /Protected name/ });
    vi.mocked(apiClient.get).mockRejectedValue(forbidden());
    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await screen.findByRole("heading", {
      name: "Administrator access required",
    });
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
  it("revalidates within 30 seconds and treats allowed:false as denial", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    setup();
    await screen.findByRole("button", { name: /Protected name/ });
    vi.mocked(apiClient.get).mockResolvedValue({ allowed: false });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_100);
    });
    expect(
      screen.getByRole("heading", { name: "Administrator access required" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expectNoProtectedData();
  });
  it.each(["other actor", "same actor relogin"])(
    "does not dispatch a paused old-form mutation after %s",
    async (switchKind) => {
      setup();
      await selectTarget();
      onlineManager.setOnline(false);
      await userEvent.click(
        screen.getByRole("button", { name: "Save profile" }),
      );
      await waitFor(() =>
        expect(client.getMutationCache().getAll()[0]?.state.isPaused).toBe(
          true,
        ),
      );
      expect(apiClient.patch).not.toHaveBeenCalled();
      await act(async () => {
        if (switchKind === "same actor relogin") {
          useAuthStore.setState({ user: null, isAuthenticated: false });
          useAuthStore.setState({ user: actor, isAuthenticated: true });
        } else useAuthStore.setState({ user: { ...actor, id: "actor-b" } });
        onlineManager.setOnline(true);
      });
      await waitFor(() =>
        expect(client.getMutationCache().getAll()[0]?.state.status).toBe(
          "error",
        ),
      );
      expect(apiClient.patch).not.toHaveBeenCalled();
      expect(apiClient.post).not.toHaveBeenCalled();
    },
  );
  it.each(["success", "denial"])(
    "never paints or caches an old actor list %s after B becomes authorized",
    async (outcome) => {
      const oldList = deferred<typeof list>();
      let firstList = true;
      const nextList = {
        ...list,
        users: [{ ...target, name: "Actor B result" }],
      };
      vi.mocked(apiClient.get).mockImplementation(async (url) => {
        if (url.startsWith("admin/cohorts?")) return cohorts;
        if (url.startsWith("admin/stats?")) return stats;
        if (url === "admin/access") return { allowed: true };
        if (firstList) {
          firstList = false;
          return oldList.promise;
        }
        return nextList;
      });
      setup();
      await waitFor(() => expect(firstList).toBe(false));
      const oldScope = currentAdminRequest();
      await act(async () => {
        useAuthStore.setState({ user: { ...actor, id: "actor-b" } });
      });
      await screen.findByRole("button", { name: /Actor B result/ });
      await act(async () => {
        if (outcome === "success") oldList.resolve(list);
        else oldList.reject(forbidden());
      });
      expect(
        screen.getByRole("button", { name: /Actor B result/ }),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Protected name/ }),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("navigation")).toBeInTheDocument();
      expect(
        client.getQueryCache().findAll({ queryKey: adminKeys.users(oldScope) }),
      ).toHaveLength(0);
    },
  );
});
