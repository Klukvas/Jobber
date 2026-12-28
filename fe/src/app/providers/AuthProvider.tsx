import { useEffect, useState } from "react";
import * as Sentry from "@sentry/react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/stores/authStore";
import { apiClient, ApiError } from "@/services/api";
import { FEATURES } from "@/shared/lib/features";
import { setPostHogUser } from "@/shared/lib/posthog";

interface AuthProviderProps {
  children: React.ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const { t } = useTranslation();
  const [isInitialized, setIsInitialized] = useState(false);
  const user = useAuthStore((s) => s.user);

  // Sync Sentry user context with auth state. The id is enough to find the
  // account, so the email never leaves for a third party.
  useEffect(() => {
    if (!FEATURES.SENTRY) return;
    if (user) {
      Sentry.setUser({ id: user.id });
    } else {
      Sentry.setUser(null);
    }
  }, [user]);

  useEffect(() => {
    setPostHogUser(user?.id ?? null);
  }, [user?.id]);

  useEffect(() => {
    const initializeAuth = async () => {
      const { user, clearAuth } = useAuthStore.getState();

      // If the user was previously authenticated, verify the session cookie
      // is still valid. The 401 interceptor in apiClient handles refresh.
      if (user) {
        try {
          await apiClient.get("session");
        } catch (error) {
          // Clear the session only when the server explicitly rejected it
          // (the interceptor has already tried a token refresh by then).
          // Network failures and 5xx must not log the user out on reload.
          if (
            error instanceof ApiError &&
            (error.status === 401 || error.status === 403)
          ) {
            clearAuth();
          }
        }
      }

      setIsInitialized(true);
    };

    initializeAuth();
  }, []);

  if (!isInitialized) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-muted-foreground">{t("common.loading")}</p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
