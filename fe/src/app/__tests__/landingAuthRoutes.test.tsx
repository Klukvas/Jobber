import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { authService } from "@/services/authService";
import { ApiError } from "@/services/api";
import { routes } from "../router";
import { scrollToSection } from "@/shared/lib/scrollToSection";
import { useAuthStore } from "@/stores/authStore";

// Reads i18n.language, which the test i18n instance does not set; the blog
// teaser plays no part in the auth routes.
vi.mock("@/features/blog/components/FromTheBlog", () => ({
  FromTheBlog: () => null,
}));

vi.mock("@/shared/lib/scrollToSection", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/shared/lib/scrollToSection")>()),
  scrollToSection: vi.fn(),
}));

/**
 * `/login`, `/register` and `/forgot-password` are the landing page with a
 * modal over it. They used to sit one level deeper in the route tree than the
 * landing page itself, so every open and close moved the page component to a
 * different depth, React rebuilt it, and the control the visitor had just
 * pressed was replaced by a brand new node. Escape then handed focus to a
 * detached element — which silently drops it on `<body>`, leaving a keyboard
 * user at the top of the document with no idea where they are.
 *
 * These run against the real route table for that reason: the defect lived in
 * the shape of the tree, not in any one component.
 */
describe("auth modal routes", () => {
  beforeEach(() => {
    useAuthStore.setState({ user: null, isAuthenticated: false });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function renderRouter(path: string) {
    const router = createMemoryRouter(routes, { initialEntries: [path] });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    return router;
  }

  function renderLanding() {
    renderRouter("/");
    // The landing header. Everything else is queried inside it, so controls
    // elsewhere on the page cannot be picked up by accident.
    return within(screen.getByTestId("landing-nav"));
  }

  it("keeps the landing page mounted while a modal route is open", async () => {
    const user = userEvent.setup();
    const navbar = renderLanding();
    const landing = screen.getByTestId("landing-nav");

    await user.click(navbar.getByRole("button", { name: "home.nav.login" }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    // The same node, not an equal one: a rebuilt page loses scroll position,
    // the forced-dark body class and — the reason this matters — the opener.
    expect(screen.getByTestId("landing-nav")).toBe(landing);
  });

  it("returns focus to the opener when Escape closes the modal", async () => {
    const user = userEvent.setup();
    const navbar = renderLanding();
    const login = navbar.getByRole("button", { name: "home.nav.login" });

    await user.click(login);
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(login);
  });

  it("returns focus to the opener after switching between auth modals", async () => {
    const user = userEvent.setup();
    const navbar = renderLanding();
    const login = navbar.getByRole("button", { name: "home.nav.login" });

    await user.click(login);
    // The "no account yet?" control inside the login modal, which navigates to
    // /register and takes its own opener down with it.
    const dialog = screen.getByRole("dialog");
    await user.click(
      within(dialog).getByRole("button", { name: "auth.register" }),
    );
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(login);
  });

  it("switches an existing account to login with only the submitted email", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "register").mockRejectedValue(
      new ApiError("Account exists", "USER_ALREADY_EXISTS", 409),
    );
    const router = renderRouter("/register?next=%2Fapp%2Fsettings");
    const register = within(screen.getByRole("dialog"));
    await user.type(
      register.getByLabelText("auth.email"),
      "reader@example.org",
    );
    await user.type(
      register.getByLabelText("auth.password"),
      "examplepassword",
    );
    await user.click(register.getByRole("button", { name: "auth.register" }));
    await user.click(
      await register.findByRole("button", { name: "auth.signInInstead" }),
    );

    const login = within(
      await screen.findByRole("dialog", { name: "auth.login" }),
    );
    expect(router.state.location.pathname).toBe("/login");
    expect(router.state.location.search).toBe("?next=%2Fapp%2Fsettings");
    expect(login.getByLabelText("auth.email")).toHaveValue(
      "reader@example.org",
    );
    expect(login.getByLabelText("auth.password")).toHaveValue("");
  });

  it("returns focus to the opener from the forgot-password modal", async () => {
    const user = userEvent.setup();
    const navbar = renderLanding();
    const login = navbar.getByRole("button", { name: "home.nav.login" });

    await user.click(login);
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "auth.forgotPassword",
      }),
    );
    await user.keyboard("{Escape}");

    expect(document.activeElement).toBe(login);
  });

  it("returns focus to the menu trigger when a mobile-menu login is dismissed", async () => {
    const user = userEvent.setup();
    const navbar = renderLanding();
    const toggle = navbar.getByTestId("landing-menu-toggle");

    await user.click(toggle);
    await user.click(
      within(document.getElementById("home-mobile-menu")!).getByRole("button", {
        name: "home.nav.login",
      }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(toggle);
  });

  it("returns focus to the trigger from the persistent mobile Start free", async () => {
    const user = userEvent.setup();
    const navbar = renderLanding();

    await user.click(navbar.getByTestId("landing-mobile-cta"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(
      navbar.getByTestId("landing-menu-toggle"),
    );
  });

  // A public page keeps itself under the modal it opened, so the control that
  // opened it is still there to take focus back.
  it.each([
    ["Escape", "{Escape}"],
    ["the close button", null],
  ])(
    "returns focus to the public-page Log in after %s closes the modal",
    async (_how, key) => {
      const user = userEvent.setup();
      const router = renderRouter("/docs/mcp");

      await user.click(
        within(screen.getByTestId("landing-nav")).getByRole("button", {
          name: "home.nav.login",
        }),
      );
      const dialog = screen.getByRole("dialog");
      if (key) await user.keyboard(key);
      else
        await user.click(
          within(dialog).getByRole("button", { name: "common.close" }),
        );

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/docs/mcp");
      expect(document.activeElement).toBe(
        within(screen.getByTestId("landing-nav")).getByRole("button", {
          name: "home.nav.login",
        }),
      );
    },
  );

  // History keeps state across reloads and Back. The opener has to be used
  // once, or every revisit of the entry would pull focus with no modal shown.
  it("consumes the opener so a revisit of the same entry does not focus again", async () => {
    const user = userEvent.setup();
    const router = renderRouter("/docs/mcp");
    const navLogin = () =>
      within(screen.getByTestId("landing-nav")).getByRole("button", {
        name: "home.nav.login",
      });

    await user.click(navLogin());
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(navLogin());
    expect(router.state.location.pathname).toBe("/docs/mcp");
    expect(router.state.location.state).toBeNull();

    (document.activeElement as HTMLElement).blur();
    await act(() => router.navigate("/pricing"));
    await act(() => router.navigate(-1));

    expect(router.state.location.pathname).toBe("/docs/mcp");
    expect(router.state.location.state).toBeNull();
    expect(document.activeElement).not.toBe(navLogin());
  });

  it("does not leave the opener on the entry before the app after a sign-in", async () => {
    const user = userEvent.setup();
    vi.spyOn(authService, "login").mockResolvedValue({
      user: { id: "u1", email: "reader@example.org" },
    } as Awaited<ReturnType<typeof authService.login>>);
    const router = renderRouter("/docs/mcp");

    await user.click(
      within(screen.getByTestId("landing-nav")).getByRole("button", {
        name: "home.nav.login",
      }),
    );
    const dialog = within(screen.getByRole("dialog"));
    await user.type(dialog.getByLabelText("auth.email"), "reader@example.org");
    await user.type(dialog.getByLabelText("auth.password"), "examplepassword");
    await user.click(dialog.getByRole("button", { name: "auth.login" }));
    // /app redirects on to /app/jobs; going Back before that lands would
    // race the redirect.
    await waitFor(() =>
      expect(router.state.location.pathname).toBe("/app/jobs"),
    );

    await act(() => router.navigate(-1));
    expect(router.state.location.pathname).toBe("/docs/mcp");
    expect(router.state.location.state).toBeNull();
  });

  it("returns focus to the public-page Start free after the register modal closes", async () => {
    const user = userEvent.setup();
    renderRouter("/pricing");
    // The header CTA, not the persistent mobile one with the same label.
    const desktopCta = () => {
      const [cta] = within(screen.getByTestId("landing-nav"))
        .getAllByRole("button", { name: "home.hero.cta" })
        .filter((button) => !button.dataset.testid);
      return cta;
    };

    await user.click(desktopCta());
    // Login → register inside the modal must not lose who opened it.
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", {
        name: "auth.login",
      }),
    );
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(desktopCta());
  });

  describe("opened from a public page", () => {
    const pricingLogin = () =>
      within(screen.getByTestId("pricing-page")).getAllByRole("button", {
        name: "home.nav.login",
      })[0];

    it("draws the modal over the page that opened it, not over Home", async () => {
      const user = userEvent.setup();
      const router = renderRouter("/pricing");
      const page = screen.getByTestId("pricing-page");

      await user.click(pricingLogin());

      expect(router.state.location.pathname).toBe("/login");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      // The same node: the page was not rebuilt, so it kept its scroll.
      expect(screen.getByTestId("pricing-page")).toBe(page);
      expect(screen.queryByTestId("landing-home")).not.toBeInTheDocument();
    });

    it.each([
      [
        "Escape",
        async (user: ReturnType<typeof userEvent.setup>) =>
          user.keyboard("{Escape}"),
      ],
      [
        "the close button",
        async (user: ReturnType<typeof userEvent.setup>) =>
          user.click(
            within(screen.getByRole("dialog")).getByRole("button", {
              name: "common.close",
            }),
          ),
      ],
      [
        "Back",
        async (
          _user: ReturnType<typeof userEvent.setup>,
          router: ReturnType<typeof renderRouter>,
        ) => act(() => router.navigate(-1)),
      ],
    ])(
      "goes back to the same page without scrolling it on %s",
      async (_how, close) => {
        const user = userEvent.setup();
        const scrollTo = vi
          .spyOn(window, "scrollTo")
          .mockImplementation(() => {});
        const router = renderRouter("/pricing");
        const page = screen.getByTestId("pricing-page");

        await user.click(pricingLogin());
        await close(user, router);

        await waitFor(() =>
          expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
        );
        expect(router.state.location.pathname).toBe("/pricing");
        // Back to the page's own entry, not a new one pushed on top.
        expect(router.state.historyAction).toBe("POP");
        expect(screen.getByTestId("pricing-page")).toBe(page);
        expect(scrollTo).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(pricingLogin());
      },
    );

    it("keeps the page under the modal through login → register → forgot password", async () => {
      const user = userEvent.setup();
      const router = renderRouter("/pricing");
      const page = screen.getByTestId("pricing-page");

      await user.click(pricingLogin());
      await user.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: "auth.forgotPassword",
        }),
      );
      expect(router.state.location.pathname).toBe("/forgot-password");
      expect(router.state.location.search).toBe("?returnTo=%2Fpricing");
      expect(screen.getByTestId("pricing-page")).toBe(page);

      await user.keyboard("{Escape}");

      await waitFor(() =>
        expect(router.state.location.pathname).toBe("/pricing"),
      );
      expect(screen.getByTestId("pricing-page")).toBe(page);
    });

    // In-page calls to action open the modal the same way the navbar does.
    it.each([
      [
        "the pricing table's Start free",
        "/pricing",
        () => screen.findByTestId("pricing-free-cta"),
      ],
      [
        "a comparison page's account link",
        "/compare/huntr-alternative",
        async () =>
          (
            await screen.findAllByRole("link", {
              name: "Create a Cursopus account",
            })
          )[0],
      ],
      [
        "a feature page's hero CTA",
        "/features/cover-letters",
        () =>
          screen.findByRole("button", {
            name: "featurePages.coverLetters.hero.cta",
          }),
      ],
    ])("opens register over the page from %s", async (_name, path, cta) => {
      const user = userEvent.setup();
      const router = renderRouter(path);
      const opener = await cta();
      const page = screen.getByRole("main");

      await user.click(opener);

      expect(router.state.location.pathname).toBe("/register");
      expect(router.state.location.search).toBe(
        `?returnTo=${encodeURIComponent(path)}`,
      );
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByRole("main")).toBe(page);
      expect(screen.queryByTestId("landing-home")).not.toBeInTheDocument();

      await user.keyboard("{Escape}");

      await waitFor(() =>
        expect(router.state.location.pathname).toBe(path),
      );
      expect(screen.getByRole("main")).toBe(page);
      expect(document.activeElement).toBe(opener);
    });

    it("reopens over the page on Forward", async () => {
      const user = userEvent.setup();
      const router = renderRouter("/pricing");
      const page = screen.getByTestId("pricing-page");

      await user.click(pricingLogin());
      await act(() => router.navigate(-1));
      await act(() => router.navigate(1));

      expect(router.state.location.pathname).toBe("/login");
      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(screen.getByTestId("pricing-page")).toBe(page);
    });
  });

  it("draws a direct visit to /login over Home", () => {
    renderRouter("/login");

    expect(screen.getByTestId("landing-home")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  // History state outlives a reload, but the reloaded document was served the
  // prerendered Home with the modal, and has to keep showing it.
  it("draws /login over Home when the page under it was saved by another page load", () => {
    const router = createMemoryRouter(routes, {
      initialEntries: [
        {
          pathname: "/login",
          search: "?returnTo=%2Fpricing",
          state: {
            authBackground: {
              location: {
                pathname: "/pricing",
                search: "",
                hash: "",
                key: "k",
              },
              document: "an-earlier-load",
            },
          },
        },
      ],
    });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("landing-home")).toBeInTheDocument();
    expect(screen.queryByTestId("pricing-page")).not.toBeInTheDocument();
  });

  it("keeps the auth dialogs outside the light Home wrapper", async () => {
    const user = userEvent.setup();
    const navbar = renderLanding();
    await user.click(navbar.getByRole("button", { name: "home.nav.login" }));

    expect(screen.getByTestId("landing-home")).not.toContainElement(
      screen.getByRole("dialog"),
    );
  });

  it("keeps focus on the menu trigger through login → register and login → forgot password from the mobile menu", async () => {
    const user = userEvent.setup();
    for (const [switchLabel, path] of [
      ["auth.register", "/register"],
      ["auth.forgotPassword", "/forgot-password"],
    ]) {
      const router = renderRouter("/");
      const toggle = screen.getByTestId("landing-menu-toggle");
      await user.click(toggle);
      await user.click(
        within(document.getElementById("home-mobile-menu")!).getByRole(
          "button",
          { name: "home.nav.login" },
        ),
      );
      await user.click(
        within(screen.getByRole("dialog")).getByRole("button", {
          name: switchLabel,
        }),
      );
      expect(router.state.location.pathname).toBe(path);
      await user.keyboard("{Escape}");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(document.activeElement).toBe(toggle);
      cleanup();
    }
  });

  it("scrolls to the same anchor on every click and from another route", async () => {
    const user = userEvent.setup();
    vi.mocked(scrollToSection).mockClear();
    const navbar = renderLanding();
    const pricing = navbar.getAllByRole("link", {
      name: "home.nav.pricing",
    })[0];

    await user.click(pricing);
    await waitFor(() => expect(scrollToSection).toHaveBeenCalledTimes(1));
    await user.click(pricing);
    await waitFor(() => expect(scrollToSection).toHaveBeenCalledTimes(2));
    expect(scrollToSection).toHaveBeenLastCalledWith("pricing", {
      behavior: "smooth",
    });
  });

  it("scrolls to the hash on a direct load", async () => {
    vi.mocked(scrollToSection).mockClear();
    renderRouter("/#faq");
    await waitFor(() =>
      expect(scrollToSection).toHaveBeenCalledWith("faq", {
        behavior: "smooth",
      }),
    );
  });

  it("sends a signed-in visitor away from an auth route", async () => {
    useAuthStore.setState({ isAuthenticated: true });

    const router = renderRouter("/login");

    // /app then redirects on to the app's own landing route.
    expect(router.state.location.pathname).toMatch(/^\/app/);
  });

  // Signing in turns this guard on while /login?next=… is still the route, so
  // it races the login form's redirect. It used to send everyone to /app.
  it("sends a signed-in visitor on to the page named in ?next=", async () => {
    useAuthStore.setState({ isAuthenticated: true });

    const router = renderRouter("/login?next=%2Fapp%2Fsettings");

    expect(router.state.location.pathname).toBe("/app/settings");
  });

  it("ignores a ?next= that points outside the app", async () => {
    useAuthStore.setState({ isAuthenticated: true });

    const router = renderRouter("/login?next=https%3A%2F%2Fevil.example");

    expect(router.state.location.pathname).toMatch(/^\/app/);
  });
});
