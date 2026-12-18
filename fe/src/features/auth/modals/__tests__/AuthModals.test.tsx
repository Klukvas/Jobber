import { afterEach, describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { LoginModal } from "../LoginModal";
import { RegisterModal } from "../RegisterModal";
import { ForgotPasswordModal } from "../ForgotPasswordModal";
import { AUTH_DIALOG_TITLE_IDS } from "../authDialogTitleIds";

const i18n = vi.hoisted(() => ({ language: "en" }));
afterEach(() => {
  i18n.language = "en";
});

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n,
  }),
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => vi.fn(),
  useLocation: () => ({ pathname: "/login", search: "" }),
}));

const registerMutation = vi.hoisted(() => vi.fn());
vi.mock("@/shared/lib/attribution", () => ({ getAttribution: () => ({ utm_source: "reddit" }) }));
vi.mock("@tanstack/react-query", () => ({
  useMutation: () => ({
    mutate: registerMutation,
    mutateAsync: vi.fn(),
    isPending: false,
    isError: false,
  }),
}));

vi.mock("react-hook-form", () => ({
  useForm: () => ({
    register: () => ({}),
    handleSubmit: (fn: (data: {email: string; password: string}) => void) => (e: { preventDefault: () => void }) => {
      e.preventDefault();
      fn({ email: "reader@example.org", password: "examplepassword" });
    },
    getValues: () => ({}),
    setError: vi.fn(),
    formState: { errors: {} },
  }),
}));

vi.mock("@hookform/resolvers/zod", () => ({
  zodResolver: () => vi.fn(),
}));

vi.mock("@/services/authService", () => ({
  authService: {
    login: vi.fn(),
    register: vi.fn(),
    forgotPassword: vi.fn(),
    resetPassword: vi.fn(),
    verifyEmail: vi.fn(),
  },
}));

vi.mock("@/stores/authStore", () => ({
  useAuthStore: (selector: (s: Record<string, unknown>) => unknown) =>
    selector({ setAuth: vi.fn() }),
}));

vi.mock("@/features/auth/hooks/useResendCode", () => ({
  useResendCode: () => ({
    resend: vi.fn(),
    cooldown: 0,
    canResend: true,
  }),
}));

vi.mock("@/services/api", () => ({
  ApiError: class extends Error {
    code: string;
    constructor(message: string, code: string) {
      super(message);
      this.code = code;
    }
  },
}));

vi.mock("@/shared/lib/validation", () => ({
  loginSchema: {},
  registerSchema: {},
}));

// ---------- LoginModal ----------
describe("LoginModal", () => {
  it("renders when open", () => {
    render(
      <LoginModal
        open={true}
        onOpenChange={vi.fn()}
        onSwitchToRegister={vi.fn()}
      />,
    );
    // "auth.login" appears as both title and submit button
    expect(screen.getAllByText("auth.login").length).toBeGreaterThanOrEqual(1);
  });

  it("returns null when closed", () => {
    const { container } = render(
      <LoginModal
        open={false}
        onOpenChange={vi.fn()}
        onSwitchToRegister={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders form fields", () => {
    render(
      <LoginModal
        open={true}
        onOpenChange={vi.fn()}
        onSwitchToRegister={vi.fn()}
      />,
    );
    expect(screen.getByText("auth.email")).toBeInTheDocument();
    expect(screen.getByText("auth.password")).toBeInTheDocument();
  });

  it("renders switch to register link", () => {
    render(
      <LoginModal
        open={true}
        onOpenChange={vi.fn()}
        onSwitchToRegister={vi.fn()}
      />,
    );
    expect(screen.getByText("auth.dontHaveAccount")).toBeInTheDocument();
  });
});

// ---------- RegisterModal ----------
describe("RegisterModal", () => {
  it.each([
    ["en", "en"],
    ["ru", "ru"],
    ["uk", "uk"],
    ["fr", "en"],
    ["", "en"],
  ])("submits locale %s as %s with first-touch attribution", (language, locale) => {
    i18n.language = language;
    render(<RegisterModal open onOpenChange={vi.fn()} onSwitchToLogin={vi.fn()} />);
    fireEvent.submit(screen.getByRole("button", { name: "auth.register" }).closest("form")!);
    expect(registerMutation).toHaveBeenCalledWith({
      email: "reader@example.org",
      password: "examplepassword",
      locale,
      attribution: { utm_source: "reddit" },
    });
  });
  it("renders when open", () => {
    render(
      <RegisterModal
        open={true}
        onOpenChange={vi.fn()}
        onSwitchToLogin={vi.fn()}
      />,
    );
    // The register modal renders "auth.register" as both heading and button
    expect(screen.getAllByText("auth.register").length).toBeGreaterThanOrEqual(
      1,
    );
  });

  it("returns null when closed", () => {
    const { container } = render(
      <RegisterModal
        open={false}
        onOpenChange={vi.fn()}
        onSwitchToLogin={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("describes the single password field before submission", () => {
    render(<RegisterModal open onOpenChange={vi.fn()} onSwitchToLogin={vi.fn()} />);
    expect(screen.getByLabelText("auth.email")).toBeInTheDocument();
    expect(screen.getByLabelText("auth.password")).toHaveAccessibleDescription(
      "auth.passwordHint",
    );
    expect(screen.queryByLabelText("auth.confirmPassword")).not.toBeInTheDocument();
  });
});

// ---------- ForgotPasswordModal ----------
describe("ForgotPasswordModal", () => {
  it("renders when open", () => {
    render(
      <ForgotPasswordModal
        open={true}
        onOpenChange={vi.fn()}
        onBackToLogin={vi.fn()}
      />,
    );
    expect(screen.getByText("auth.forgotPasswordTitle")).toBeInTheDocument();
  });

  it("returns null when closed", () => {
    const { container } = render(
      <ForgotPasswordModal
        open={false}
        onOpenChange={vi.fn()}
        onBackToLogin={vi.fn()}
      />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("renders email input for first step", () => {
    render(
      <ForgotPasswordModal
        open={true}
        onOpenChange={vi.fn()}
        onBackToLogin={vi.fn()}
      />,
    );
    expect(screen.getByText("auth.email")).toBeInTheDocument();
  });
});

/**
 * All three used to render `role="dialog" aria-modal="true"` with no name at
 * all: a screen reader announced "dialog" and left the user to work out which
 * one had just taken over the page. The name is the heading already on screen,
 * so it cannot drift from what everyone else reads.
 */
describe("auth dialog accessible names", () => {
  it("names the login dialog after its heading", () => {
    render(
      <LoginModal
        open
        onOpenChange={vi.fn()}
        onSwitchToRegister={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog", { name: "auth.login" })).toHaveAttribute(
      "aria-labelledby",
      AUTH_DIALOG_TITLE_IDS.login,
    );
  });

  it("names the register dialog after its heading", () => {
    render(
      <RegisterModal open onOpenChange={vi.fn()} onSwitchToLogin={vi.fn()} />,
    );

    expect(
      screen.getByRole("dialog", { name: "auth.register" }),
    ).toHaveAttribute("aria-labelledby", AUTH_DIALOG_TITLE_IDS.register);
  });

  it("names the forgot-password dialog after its heading", () => {
    render(
      <ForgotPasswordModal open onOpenChange={vi.fn()} onBackToLogin={vi.fn()} />,
    );

    expect(
      screen.getByRole("dialog", { name: "auth.forgotPasswordTitle" }),
    ).toHaveAttribute("aria-labelledby", AUTH_DIALOG_TITLE_IDS.forgotPassword);
  });

  // Three modals on one page: an id used twice would name the wrong heading.
  it("gives each dialog an id of its own", () => {
    const ids = Object.values(AUTH_DIALOG_TITLE_IDS);

    expect(new Set(ids).size).toBe(ids.length);
  });
});
