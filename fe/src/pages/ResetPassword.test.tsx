import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { expect, it, vi } from "vitest";
import { ApiError } from "@/services/api";
import { authService } from "@/services/authService";
import ResetPassword from "./ResetPassword";

vi.mock("@/services/authService", () => ({
  authService: { resetPassword: vi.fn() },
}));
vi.mock("@/shared/lib/usePageMeta", () => ({ usePageMeta: vi.fn() }));
vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

async function submitResetForm() {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/reset-password?email=user@test.com&code=123456"]}>
      <QueryClientProvider client={new QueryClient()}>
        <ResetPassword />
      </QueryClientProvider>
    </MemoryRouter>,
  );
  await user.type(screen.getByLabelText("auth.newPassword"), "validpass1");
  await user.type(screen.getByLabelText("auth.confirmPassword"), "validpass1");
  await user.click(screen.getByRole("button", { name: "auth.resetPassword" }));
}

it("focuses the success heading after resetting the password", async () => {
  vi.mocked(authService.resetPassword).mockResolvedValueOnce({
    message: "Password reset successfully",
  });
  await submitResetForm();

  expect(
    await screen.findByRole("heading", { name: "auth.passwordResetDone" }),
  ).toHaveFocus();
});

it.each([500, 502])("shows a localized server error for %i", async (status) => {
  vi.mocked(authService.resetPassword).mockRejectedValueOnce(
    new ApiError("internal detail", "INTERNAL_ERROR", status),
  );
  await submitResetForm();

  expect(await screen.findByRole("alert")).toHaveTextContent("common.serverError");
  expect(screen.queryByText("internal detail")).not.toBeInTheDocument();
  expect(screen.queryByText("auth.invalidCode")).not.toBeInTheDocument();
});
