import type { AuthPath } from "@/shared/lib/loginReturn";
import type { AuthModalRoute } from "../authModalRoutes";
import { ForgotPasswordModal } from "./ForgotPasswordModal";
import { LoginModal } from "./LoginModal";
import { RegisterModal } from "./RegisterModal";

interface AuthModalsProps {
  readonly activeModal: AuthModalRoute | null;
  readonly onClose: () => void;
  readonly onSwitch: (path: AuthPath) => void;
}

/**
 * The three auth dialogs, one of them open per the route. All three stay
 * mounted, so switching between them closes one and opens the next in the
 * same commit, and the opener's focus is handed from one to the other.
 */
export function AuthModals({
  activeModal,
  onClose,
  onSwitch,
}: AuthModalsProps) {
  const closeOnDismiss = (open: boolean) => {
    if (!open) onClose();
  };

  return (
    <>
      <LoginModal
        open={activeModal === "login"}
        onOpenChange={closeOnDismiss}
        onSwitchToRegister={() => onSwitch("/register")}
        onForgotPassword={() => onSwitch("/forgot-password")}
      />
      <RegisterModal
        open={activeModal === "register"}
        onOpenChange={closeOnDismiss}
        onSwitchToLogin={() => onSwitch("/login")}
      />
      <ForgotPasswordModal
        open={activeModal === "forgot-password"}
        onOpenChange={closeOnDismiss}
        onBackToLogin={() => onSwitch("/login")}
      />
    </>
  );
}
