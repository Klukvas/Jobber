import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { authService } from "@/services/authService";
import { useResendCode } from "@/features/auth/hooks/useResendCode";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { PasswordInput } from "@/shared/ui/PasswordInput";
import { Label } from "@/shared/ui/Label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/shared/ui/Dialog";
import { AUTH_DIALOG_TITLE_IDS } from "@/features/auth/modals/authDialogTitleIds";
import { ApiError } from "@/services/api";
import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_CHARS,
  passwordByteLength,
  passwordCharLength,
} from "@/shared/lib/validation";
import { Loader2, CheckCircle2 } from "lucide-react";

interface ForgotPasswordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBackToLogin: () => void;
}

type Step = "email" | "code" | "done";

function ModalContent({
  onBackToLogin,
}: Omit<ForgotPasswordModalProps, "open" | "onOpenChange">) {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (step === "done") {
      document.getElementById(AUTH_DIALOG_TITLE_IDS.forgotPassword)?.focus();
    }
  }, [step]);

  const forgotMutation = useMutation({
    mutationFn: authService.forgotPassword,
    onSuccess: () => setStep("code"),
    onError: () => setStep("code"), // Always advance to prevent enumeration
  });

  const resend = useResendCode({
    mutationFn: () => authService.forgotPassword({ email }),
    storageKey: `reset_${email}`,
  });

  const resetMutation = useMutation({
    mutationFn: authService.resetPassword,
    onSuccess: () => setStep("done"),
    onError: (err: ApiError) => {
      if (err.status >= 500 && err.status < 600) {
        setError("common.serverError");
      } else if (err.code === "TOO_MANY_ATTEMPTS") {
        setError("auth.tooManyAttempts");
      } else if (err.code === "PASSWORD_TOO_LONG") {
        // The client check below normally catches this first; the mapping is
        // here so a rejected password never reads as a bad code.
        setError("errors.passwordTooLong");
      } else {
        setError("auth.invalidCode");
      }
    },
  });

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!email || !/\S+@\S+\.\S+/.test(email)) {
      setError("errors.invalidEmail");
      return;
    }

    forgotMutation.mutate({ email });
  };

  const handleResetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (code.length !== 6) {
      setError("auth.invalidCode");
      return;
    }

    // Code points, like the server: `.length` counts UTF-16 units and reads
    // four emoji as eight characters.
    if (passwordCharLength(newPassword) < MIN_PASSWORD_CHARS) {
      setError("errors.passwordTooShort");
      return;
    }

    // bcrypt's limit is in bytes: 40 Cyrillic characters are 80 bytes and
    // would be refused by the server after a pointless round-trip.
    if (passwordByteLength(newPassword) > MAX_PASSWORD_BYTES) {
      setError("errors.passwordTooLong");
      return;
    }

    resetMutation.mutate({ email, code, password: newPassword });
  };

  if (step === "done") {
    return (
      <>
        <DialogHeader>
          <DialogTitle
            id={AUTH_DIALOG_TITLE_IDS.forgotPassword}
            tabIndex={-1}
            className="w-fit max-w-[calc(100%-4rem)] self-center text-2xl font-bold sm:self-start"
          >
            {t("auth.passwordResetDone")}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <CheckCircle2 className="h-12 w-12 text-green-500" />
          <p className="text-muted-foreground">
            {t("auth.passwordResetDoneDescription")}
          </p>
          <Button onClick={onBackToLogin}>{t("auth.login")}</Button>
        </div>
      </>
    );
  }

  if (step === "code") {
    return (
      <>
        <DialogHeader>
          <DialogTitle
            id={AUTH_DIALOG_TITLE_IDS.forgotPassword}
            className="text-2xl font-bold"
          >
            {t("auth.resetPasswordTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("auth.enterResetCode", { email })}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleResetSubmit} className="mt-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="forgot-code">{t("auth.verificationCode")}</Label>
            <Input
              id="forgot-code"
              value={code}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(val);
                setError("");
              }}
              placeholder="000000"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              className="text-center text-2xl font-mono tracking-[0.3em]"
              aria-invalid={error === "auth.invalidCode"}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="forgot-new-password">{t("auth.newPassword")}</Label>
            <PasswordInput
              id="forgot-new-password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {t(error)}
            </p>
          )}
          <Button
            type="submit"
            className="w-full"
            disabled={resetMutation.isPending || code.length !== 6}
          >
            {resetMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin motion-reduce:animate-none" />
            ) : null}
            {t("auth.resetPassword")}
          </Button>
          {resend.isLimitReached ? (
            <p className="text-center text-sm text-destructive">
              {t("auth.resendLimitReached")}
            </p>
          ) : (
            <>
              <div className="flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resend.resend}
                  disabled={resend.isDisabled}
                >
                  {resend.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin motion-reduce:animate-none" />
                  ) : null}
                  {resend.cooldown > 0
                    ? t("auth.resendCodeCooldown", {
                        seconds: resend.cooldown,
                      })
                    : t("auth.resendCode")}
                </Button>
              </div>
              {resend.isSuccess && (
                <p className="text-center text-sm text-green-600">
                  {t("auth.codeResent")}
                </p>
              )}
              {resend.resendError && (
                <p className="text-center text-sm text-destructive">
                  {t(resend.resendError)}
                </p>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onBackToLogin}
            className="w-full text-center text-sm font-medium text-primary-ink hover:underline max-sm:min-h-11"
          >
            {t("auth.backToLogin")}
          </button>
        </form>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle
          id={AUTH_DIALOG_TITLE_IDS.forgotPassword}
          className="text-2xl font-bold"
        >
          {t("auth.forgotPasswordTitle")}
        </DialogTitle>
        <DialogDescription>
          {t("auth.forgotPasswordDescription")}
        </DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={handleEmailSubmit} className="mt-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="forgot-email">{t("auth.email")}</Label>
            <Input
              id="forgot-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              spellCheck={false}
              autoCapitalize="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!error}
            />
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {t(error)}
              </p>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4">
          <Button
            type="submit"
            className="w-full"
            disabled={forgotMutation.isPending}
          >
            {forgotMutation.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin motion-reduce:animate-none" />
            ) : null}
            {t("auth.sendResetCode")}
          </Button>
          <button
            type="button"
            onClick={onBackToLogin}
            className="text-center text-sm font-medium text-primary-ink hover:underline max-sm:min-h-11"
          >
            {t("auth.backToLogin")}
          </button>
        </div>
      </form>
    </>
  );
}

export function ForgotPasswordModal({
  open,
  onOpenChange,
  onBackToLogin,
}: ForgotPasswordModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy={AUTH_DIALOG_TITLE_IDS.forgotPassword}
      swipeToDismiss
      className="max-sm:h-full max-sm:max-w-none"
    >
      <DialogContent
        onClose={() => onOpenChange(false)}
        className="max-sm:m-0 max-sm:h-full max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none max-sm:border-0 max-sm:pt-[calc(1.5rem_+_env(safe-area-inset-top))] max-sm:pb-[calc(1.5rem_+_env(safe-area-inset-bottom))]"
      >
        <ModalContent
          key={open ? "open" : "closed"}
          onBackToLogin={onBackToLogin}
        />
      </DialogContent>
    </Dialog>
  );
}
