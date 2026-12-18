import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import { authService } from "@/services/authService";
import { Button } from "@/shared/ui/Button";
import { useResendCode } from "../hooks/useResendCode";

// Mount only on the code step so the timer and stored block start with the
// submitted address, even if the form was open for a while before submission.
export function ResendVerification({
  email,
  initialCooldown,
  inline = false,
}: {
  email: string;
  initialCooldown?: number;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const resend = useResendCode({
    mutationFn: () => authService.resendVerification({ email }),
    storageKey: `verify_${email}`,
    initialCooldown,
  });

  if (resend.isLimitReached) {
    return (
      <p className="text-sm text-destructive">{t("auth.resendLimitReached")}</p>
    );
  }

  return (
    <>
      <Button
        variant={inline ? "link" : "outline"}
        size={inline ? "sm" : "default"}
        className={
          inline ? "h-auto p-0 text-yellow-700 dark:text-yellow-300" : undefined
        }
        onClick={resend.resend}
        disabled={resend.isDisabled}
      >
        {resend.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
        {resend.cooldown > 0
          ? t("auth.resendCodeCooldown", { seconds: resend.cooldown })
          : t("auth.resendCode")}
      </Button>
      {resend.isSuccess && (
        <p className="text-sm text-green-600">{t("auth.codeResent")}</p>
      )}
      {resend.resendError && (
        <p role="alert" className="text-sm text-destructive">
          {t(resend.resendError)}
        </p>
      )}
    </>
  );
}
