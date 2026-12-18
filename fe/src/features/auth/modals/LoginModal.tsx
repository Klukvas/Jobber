import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginFormData } from "@/shared/lib/validation";
import { authService } from "@/services/authService";
import { useAuthStore } from "@/stores/authStore";
import { ResendVerification } from "./ResendVerification";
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
import type { ApiError } from "@/services/api";
import {
  authErrorMessageKey,
  verificationErrorMessageKey,
} from "@/features/auth/authErrorMessage";
import { takeLoginEmail } from "@/features/auth/loginPrefill";
import { readReturnTo } from "@/shared/lib/loginReturn";
import { Loader2, Mail } from "lucide-react";

interface LoginModalProps {
  open: boolean;
  onAuthenticated?: () => void;
  onOpenChange: (open: boolean) => void;
  onSwitchToRegister: () => void;
  onForgotPassword?: () => void;
}

function ModalContent({
  onAuthenticated,
  onOpenChange,
  onSwitchToRegister,
  onForgotPassword,
}: Omit<LoginModalProps, "open">) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");

  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    const email = takeLoginEmail();
    if (email) setValue("email", email);
  }, [setValue]);

  const loginMutation = useMutation({
    mutationFn: authService.login,
    gcTime: 0,
    onSuccess: (data) => {
      setAuth(data.user);
      onOpenChange(false);
      if (onAuthenticated) onAuthenticated();
      else navigate(readReturnTo(location.search) ?? "/app");
    },
    onError: (error: ApiError) => {
      if (error.code === "EMAIL_NOT_VERIFIED") return;
      setError("password", { message: authErrorMessageKey(error) });
    },
  });

  const unverified =
    loginMutation.error?.code === "EMAIL_NOT_VERIFIED"
      ? loginMutation.variables
      : null;

  const verifyMutation = useMutation({
    mutationFn: authService.verifyEmail,
    onSuccess: () => {
      trackConversion({ name: "email_verified" });
      setCode("");
      setCodeError("");
      if (unverified) loginMutation.mutate(unverified);
    },
    onError: (error: ApiError) => {
      setCodeError(verificationErrorMessageKey(error));
    },
  });

  const onSubmit = (data: LoginFormData) => {
    setCode("");
    setCodeError("");
    loginMutation.mutate(data);
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError("");
    if (code.length !== 6) {
      setCodeError("auth.invalidCode");
      return;
    }
    if (unverified) verifyMutation.mutate({ email: unverified.email, code });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle
          id={AUTH_DIALOG_TITLE_IDS.login}
          className="text-2xl font-bold"
        >
          {t("auth.login")}
        </DialogTitle>
        <DialogDescription>{t("auth.loginDescription")}</DialogDescription>
      </DialogHeader>

      {unverified && (
        <div className="rounded-md border border-yellow-300 bg-yellow-50 p-3 dark:border-yellow-700 dark:bg-yellow-950">
          <div className="flex items-start gap-2">
            <Mail className="mt-0.5 h-4 w-4 text-yellow-600 dark:text-yellow-400" />
            <div className="w-full space-y-3 text-sm">
              <p className="font-medium text-yellow-800 dark:text-yellow-200">
                {t("auth.emailNotVerified")}
              </p>
              <form onSubmit={handleVerify} className="space-y-2">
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
                  className="text-center text-lg font-mono tracking-[0.3em]"
                  aria-invalid={!!codeError}
                />
                {codeError && (
                  <p role="alert" className="text-sm text-destructive">
                    {t(codeError)}
                  </p>
                )}
                <Button
                  type="submit"
                  size="sm"
                  className="w-full"
                  disabled={verifyMutation.isPending || code.length !== 6}
                >
                  {verifyMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  ) : null}
                  {t("auth.verifyCode")}
                </Button>
              </form>
              <ResendVerification
                key={unverified.email}
                email={unverified.email}
                initialCooldown={0}
                inline
              />
            </div>
          </div>
        </div>
      )}

      <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-4">
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="login-email">{t("auth.email")}</Label>
            <Input
              id="login-email"
              type="email"
              placeholder="you@example.com"
              autoComplete="email"
              spellCheck={false}
              autoCapitalize="off"
              {...register("email")}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? "login-email-error" : undefined}
            />
            {errors.email && (
              <p
                id="login-email-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {t(errors.email.message ?? "")}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">{t("auth.password")}</Label>
              {onForgotPassword && (
                <button
                  type="button"
                  onClick={onForgotPassword}
                  className="inline-flex items-center max-sm:min-h-11 text-xs font-medium text-primary-ink hover:underline"
                >
                  {t("auth.forgotPassword")}
                </button>
              )}
            </div>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              {...register("password")}
              aria-invalid={!!errors.password}
              aria-describedby={
                errors.password ? "login-password-error" : undefined
              }
            />
            {errors.password && (
              <p
                id="login-password-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {t(errors.password.message ?? "")}
              </p>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4">
          <Button
            type="submit"
            className="w-full"
            disabled={loginMutation.isPending || verifyMutation.isPending}
          >
            {loginMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("common.loading")}
              </>
            ) : (
              t("auth.login")
            )}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.dontHaveAccount")}{" "}
            <button
              type="button"
              onClick={onSwitchToRegister}
              className="inline-flex items-center max-sm:min-h-11 font-medium text-primary-ink hover:underline"
            >
              {t("auth.register")}
            </button>
          </p>
        </div>
      </form>
    </>
  );
}

export function LoginModal({
  onAuthenticated,
  open,
  onOpenChange,
  onSwitchToRegister,
  onForgotPassword,
}: LoginModalProps) {
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy={AUTH_DIALOG_TITLE_IDS.login}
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
          onSwitchToRegister={onSwitchToRegister}
          onForgotPassword={onForgotPassword}
        />
      </DialogContent>
    </Dialog>
  );
}
