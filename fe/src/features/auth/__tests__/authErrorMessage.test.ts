import { expect, it } from "vitest";
import { authErrorMessageKey, verificationErrorMessageKey } from "../authErrorMessage";
import { ApiError } from "@/services/api";

it.each([
  ["UNKNOWN_ERROR", 429, "auth.rateLimited"],
  ["RATE_LIMIT_EXCEEDED", 400, "auth.rateLimited"],
  ["TOO_MANY_ATTEMPTS", 400, "auth.rateLimited"],
  ["NETWORK_ERROR", 0, "auth.networkError"],
  ["TIMEOUT_ERROR", 0, "auth.networkError"],
  ["INVALID_RESPONSE", 0, "errors.somethingWentWrong"],
  ["UNKNOWN_ERROR", 500, "errors.somethingWentWrong"],
] as const)("maps %s (%i) to localized copy", (code, status, key) => {
  expect(authErrorMessageKey(new ApiError("Backend message", code, status))).toBe(key);
});

it("distinguishes an exhausted verification code from a request limit", () => {
  expect(verificationErrorMessageKey(new ApiError("", "TOO_MANY_ATTEMPTS", 429)))
    .toBe("auth.tooManyAttempts");
  expect(verificationErrorMessageKey(new ApiError("", "UNKNOWN_ERROR", 429)))
    .toBe("auth.rateLimited");
});
