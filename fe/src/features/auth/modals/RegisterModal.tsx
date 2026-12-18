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
import { ResendVerification } from "./ResendVerification";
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
import type { ApiError } from "@/services/api";
import {
  authErrorMessageKey,
  verificationErrorMessageKey,
} from "@/features/auth/authErrorMessage";
import { saveLoginEmail } from "@/features/auth/loginPrefill";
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
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState("");
  const [loginError, setLoginError] = useState("");

  const {
    register,
    handleSubmit,
    getValues,
    reset,
    setError,
    setFocus,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const registerMutation = useMutation({
    mutationFn: authService.register,
    gcTime: 0,
    onSuccess: (_, { email }) => {
      reset({ email, password: "" });
      trackConversion({ name: "sign_up" });
    },
    onError: (error: ApiError) => {
      const message = authErrorMessageKey(error);
      if (error.code === "USER_ALREADY_EXISTS") {
        setError("email", { type: error.code, message });
        setFocus("email");
      } else if (
        error.code === "INVALID_PASSWORD" ||
        error.code === "PASSWORD_TOO_LONG"
      ) {
        setError("password", { message });
        setFocus("password");
      } else {
        setError("root.server", { message });
      }
    },
  });

  const registered = registerMutation.isSuccess
    ? registerMutation.variables
    : null;

  const switchToLogin = () => {
    saveLoginEmail(getValues("email"));
    onSwitchToLogin();
  };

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
      setLoginError(authErrorMessageKey(error));
    },
    onSettled: () => {
      registerMutation.reset();
      loginMutation.reset();
    },
  });

  const verifyMutation = useMutation({
    mutationFn: authService.verifyEmail,
    onSuccess: () => {
      trackConversion({ name: "email_verified" });
      if (registered) {
        const { email, password } = registered;
        loginMutation.mutate({ email, password });
      }
    },
    onError: (error: ApiError) => {
      setCodeError(verificationErrorMessageKey(error));
    },
  });

  const onSubmit = (data: RegisterFormData) => {
    const language = i18n.language;
    registerMutation.mutate({
      email: data.email,
      password: data.password,
      locale: language === "ru" || language === "uk" ? language : "en",
      attribution: getAttribution(),
    });
  };

  const handleVerify = (e: React.FormEvent) => {
    e.preventDefault();
    setCodeError("");

    if (code.length !== 6) {
      setCodeError("auth.invalidCode");
      return;
    }

    if (registered) verifyMutation.mutate({ email: registered.email, code });
  };

  if (loginError) {
    return (
      <>
        <DialogHeader>
          <DialogTitle
            id={AUTH_DIALOG_TITLE_IDS.register}
            className="text-2xl font-bold"
          >
            {t("auth.emailVerified")}
          </DialogTitle>
        </DialogHeader>
        <p role="alert" className="my-4 text-sm text-destructive">
          {t(loginError)}
        </p>
        <Button className="w-full" onClick={switchToLogin}>
          {t("auth.login")}
        </Button>
      </>
    );
  }

  if (registered) {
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
            {t("auth.verificationCodeSent", { email: registered.email })}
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
                {t(codeError)}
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
          <ResendVerification email={registered.email} />
          <button
            type="button"
            onClick={switchToLogin}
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
            {errors.email?.type === "USER_ALREADY_EXISTS" && (
              <Button
                type="button"
                variant="link"
                className="px-0"
                onClick={switchToLogin}
              >
                {t("auth.signInInstead")}
              </Button>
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
                errors.password
                  ? "register-password-error"
                  : "register-password-hint"
              }
            />
            {errors.password ? (
              <p
                id="register-password-error"
                role="alert"
                className="text-sm text-destructive"
              >
                {t(errors.password.message ?? "")}
              </p>
            ) : (
              <p
                id="register-password-hint"
                className="text-sm text-muted-foreground"
              >
                {t("auth.passwordHint")}
              </p>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col gap-4">
          {errors.root?.server?.message && (
            <p role="alert" className="text-sm text-destructive">
              {t(errors.root.server.message)}
            </p>
          )}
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
              onClick={switchToLogin}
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
