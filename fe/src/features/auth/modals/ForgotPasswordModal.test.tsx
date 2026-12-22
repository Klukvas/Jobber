import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ApiError } from "@/services/api";
import { authService } from "@/services/authService";
import { ForgotPasswordModal } from "./ForgotPasswordModal";

vi.mock("@/services/authService", () => ({
  authService: {
    forgotPassword: vi.fn().mockResolvedValue(undefined),
    resetPassword: vi.fn(),
  },
}));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

it.each([500, 503])("keeps the code usable after a %i response", async (status) => {
  const user = userEvent.setup();
  vi.mocked(authService.resetPassword)
    .mockRejectedValueOnce(new ApiError("internal detail", "INTERNAL_ERROR", status))
    .mockResolvedValueOnce({ message: "Password reset successfully" });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ForgotPasswordModal open onOpenChange={vi.fn()} onBackToLogin={vi.fn()} />
    </QueryClientProvider>,
  );
  await user.type(screen.getByLabelText("auth.email"), "user@test.com");
  await user.click(screen.getByRole("button", { name: "auth.sendResetCode" }));
  const code = await screen.findByLabelText("auth.verificationCode");
  await user.type(code, "123456");
  await user.type(screen.getByLabelText("auth.newPassword"), "validpass1");
  const submit = screen.getByRole("button", { name: "auth.resetPassword" });
  await user.click(submit);

  expect(await screen.findByRole("alert")).toHaveTextContent("common.serverError");
  expect(code).toHaveAttribute("aria-invalid", "false");
  expect(code).toHaveValue("123456");
  await user.click(submit);
  expect(await screen.findByText("auth.passwordResetDoneDescription")).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "auth.passwordResetDone" })).toHaveFocus();
});
