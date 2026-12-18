import { readReturnTo } from "@/shared/lib/loginReturn";
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema, type RegisterFormData } from "@/shared/lib/validation";
import { authService } from "@/services/authService";
import { useAuthStore } from "@/stores/authStore";
import { useResendCode } from "@/features/auth/hooks/useResendCode";
import { getAttribution } from "@/shared/lib/attribution";
import { trackConversion } from "@/shared/lib/analytics";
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
import { Loader2, Mail } from "lucide-react";

interface RegisterModalProps {
  open: boolean;
  onAuthenticated?: () => void;
  onOpenChange: (open: boolean) => void;
  onSwitchToLogin: () => void;
}

function ModalContent({
  onAuthenticated,
  onOpenChange,
  onSwitchToLogin,
}: Omit<RegisterModalProps, "open">) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");

  const {
    register,
    handleSubmit,
    getValues,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const registerMutation = useMutation({
    mutationFn: authService.register,
    onSuccess: () => {
      trackConversion({ name: "sign_up" });
      setRegisteredEmail(getValues("email"));
    },
    // Attach the failure to the field it is actually about. Everything used to
    // land under Email, so an over-long password reported "Invalid request
    // payload" next to an address that was perfectly fine.
    //
    // Both password rejections get localised copy. The backend answers in
    // English only, and rendering `error.message` put "password must be at
    // least 8 characters" into the middle of an otherwise Russian or Ukrainian
    // form — the rule is the same one the client already states, so it is said
    // in the customer's language.
    onError: (error: ApiError) => {
      const isPasswordError =
        error.code === "INVALID_PASSWORD" || error.code === "PASSWORD_TOO_LONG";
      const field = isPasswordError ? "password" : "email";
      setError(field, {
        message: isPasswordError
          ? t(
              error.code === "PASSWORD_TOO_LONG"
                ? "errors.passwordTooLong"
                : "errors.passwordTooShort",
            )
          : error.code === "USER_ALREADY_EXISTS"
            ? t("auth.emailAlreadyRegistered")
            : error.message || t("errors.somethingWentWrong"),
      });
      setFocus(field);
    },
  });

  const resend = useResendCode({
    mutationFn: () =>
      authService.resendVerification({ email: registeredEmail! }),
    storageKey: `verify_${getValues("email")}`,
  });

  const loginMutation = useMutation({
    mutationFn: authService.login,
    onSuccess: (data) => {
      setAuth(data.user);
      onOpenChange(false);
      if (onAuthenticated) onAuthenticated();
      else navigate(readReturnTo(location.search) ?? "/app");
    },
  });

  const verifyMutation = useMutation({
    mutationFn: authService.verifyEmail,
    onSuccess: () => {
      trackConversion({ name: "email_verified" });
      const { email, password } = getValues();
      loginMutation.mutate({ email, password });
    },
    onError: (error: ApiError) => {
      if (error.code === "TOO_MANY_ATTEMPTS") {
        setCodeError(t("auth.tooManyAttempts"));
      } else {
        setCodeError(t("auth.invalidCode"));
      }
    },
  });

  const onSubmit = (data: RegisterFormData) => {
    registerMutation.mutate({ email: data.email, password: data.password, attribution: getAttribution() });
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError("");

    if (code.length !== 6) {
      setCodeError(t("auth.invalidCode"));
      return;
    }

    verifyMutation.mutate({ email: registeredEmail!, code });
  };

  if (registeredEmail) {
    return (
      <>
        <DialogHeader>
          <DialogTitle
            id={AUTH_DIALOG_TITLE_IDS.register}
            className="text-2xl font-bold"
          >
            {t("auth.enterCode")}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-4 text-center">
          <Mail className="h-12 w-12 text-primary-ink" />
          <p className="text-muted-foreground">
            {t("auth.verificationCodeSent", { email: registeredEmail })}
          </p>
          <form onSubmit={handleVerify} className="w-full space-y-4">
            <Input
              value={code}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(val);
                setCodeError("");
              }}
              placeholder="000000"
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-label={t("auth.verificationCode")}
              maxLength={6}
              autoFocus
              className="text-center text-2xl font-mono tracking-[0.3em]"
              aria-invalid={!!codeError}
            />
            {codeError && (
              <p role="alert" className="text-sm text-destructive">
                {codeError}
              </p>
            )}
            <Button
              type="submit"
              className="w-full"
              disabled={
                verifyMutation.isPending ||
                loginMutation.isPending ||
                code.length !== 6
              }
            >
              {verifyMutation.isPending || loginMutation.isPending ? (
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
              ) : null}
              {loginMutation.isPending
                ? t("common.loading")
                : t("auth.verifyCode")}
            </Button>
          </form>
          {resend.isLimitReached ? (
            <p className="text-sm text-destructive">
              {t("auth.resendLimitReached")}
            </p>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={resend.resend}
                disabled={resend.isDisabled}
              >
                {resend.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : null}
                {resend.cooldown > 0
                  ? t("auth.resendCodeCooldown", {
                      seconds: resend.cooldown,
                    })
                  : t("auth.resendCode")}
              </Button>
              {resend.isSuccess && (
                <p className="text-sm text-green-600">{t("auth.codeResent")}</p>
              )}
              {resend.resendError && (
                <p className="text-sm text-destructive">
                  {t(resend.resendError)}
                </p>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onSwitchToLogin}
            className="inline-flex items-center max-sm:min-h-11 text-sm font-medium text-primary-ink hover:underline"
          >
            {t("auth.backToLogin")}
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle
          id={AUTH_DIALOG_TITLE_IDS.register}
          className="text-2xl font-bold"
        >
          {t("auth.register")}
        </DialogTitle>
        <DialogDescription>{t("auth.registerDescription")}</DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="register-email">{t("auth.email")}</Label>
            <Input
              id="register-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              spellCheck={false}
              autoCapitalize="off"
              {...register("email")}
              aria-invalid={!!errors.email}
              aria-describedby={
                errors.email ? "register-email-error" : undefined
              }
            />
            {errors.email && (
              <p
                id="register-email-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {t(errors.email.message ?? "")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="register-password">{t("auth.password")}</Label>
            <PasswordInput
              id="register-password"
              autoComplete="new-password"
              {...register("password")}
              aria-invalid={!!errors.password}
              aria-describedby={
                errors.password ? "register-password-error" : undefined
              }
            />
            {errors.password && (
              <p
                id="register-password-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {t(errors.password.message ?? "")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="register-confirmPassword">
              {t("auth.confirmPassword")}
            </Label>
            <PasswordInput
              id="register-confirmPassword"
              autoComplete="new-password"
              {...register("confirmPassword")}
              aria-invalid={!!errors.confirmPassword}
              aria-describedby={
                errors.confirmPassword
                  ? "register-confirmPassword-error"
                  : undefined
              }
            />
            {errors.confirmPassword && (
              <p
                id="register-confirmPassword-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {t(errors.confirmPassword.message ?? "")}
              </p>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4">
          <Button
            type="submit"
            className="w-full"
            disabled={registerMutation.isPending}
          >
            {registerMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("common.loading")}
              </>
            ) : (
              t("auth.register")
            )}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.alreadyHaveAccount")}{" "}
            <button
              type="button"
              onClick={onSwitchToLogin}
              className="inline-flex items-center justify-center max-sm:min-h-11 max-sm:min-w-11 max-sm:px-1 font-medium text-primary-ink hover:underline"
            >
              {t("auth.login")}
            </button>
          </p>
        </div>
      </form>
    </>
  );
}

export function RegisterModal({
  onAuthenticated,
  open,
  onOpenChange,
  onSwitchToLogin,
}: RegisterModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy={AUTH_DIALOG_TITLE_IDS.register}
      swipeToDismiss
      className="max-sm:h-full max-sm:max-w-none"
    >
      <DialogContent
        onClose={() => onOpenChange(false)}
        className="max-sm:m-0 max-sm:h-full max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none max-sm:border-0 max-sm:pt-[calc(1.5rem_+_env(safe-area-inset-top))] max-sm:pb-[calc(1.5rem_+_env(safe-area-inset-bottom))]"
      >
        <ModalContent
          onAuthenticated={onAuthenticated}
          key={open ? "open" : "closed"}
          onOpenChange={onOpenChange}
          onSwitchToLogin={onSwitchToLogin}
        />
      </DialogContent>
    </Dialog>
  );
}
