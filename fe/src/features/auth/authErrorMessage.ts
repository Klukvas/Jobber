import type { ApiError } from "@/services/api";

// The API's English message is for logs. Only translation keys reach the form.
const MESSAGE_KEY_BY_CODE: Readonly<Record<string, string>> = {
  INVALID_CREDENTIALS: "auth.invalidCredentials",
  INVALID_PASSWORD: "errors.passwordTooShort",
  PASSWORD_TOO_LONG: "errors.passwordTooLong",
  USER_ALREADY_EXISTS: "auth.emailAlreadyRegistered",
  RATE_LIMIT_EXCEEDED: "auth.rateLimited",
  TOO_MANY_ATTEMPTS: "auth.rateLimited",
  NETWORK_ERROR: "auth.networkError",
  TIMEOUT_ERROR: "auth.networkError",
};

export const GENERIC_AUTH_ERROR_KEY = "errors.somethingWentWrong";

export function authErrorMessageKey(
  error: unknown,
  fallback = GENERIC_AUTH_ERROR_KEY,
): string {
  const { code, status } = (error as Partial<ApiError> | null) ?? {};
  if (status === 429) return "auth.rateLimited";
  if (typeof code === "string" && Object.hasOwn(MESSAGE_KEY_BY_CODE, code)) {
    return MESSAGE_KEY_BY_CODE[code];
  }
  return fallback;
}

export function verificationErrorMessageKey(error: ApiError): string {
  // Exhausting a particular code requires a new code, not just a wait.
  return error.code === "TOO_MANY_ATTEMPTS"
    ? "auth.tooManyAttempts"
    : authErrorMessageKey(error, "auth.invalidCode");
}
