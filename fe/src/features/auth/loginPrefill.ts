import { emailSchema } from "@/shared/lib/validation";

const KEY = "cursopus.loginPrefill";

function isValidEmail(email: unknown): email is string {
  return (
    typeof email === "string" &&
    email.length <= 254 &&
    emailSchema.safeParse(email).success
  );
}

export function saveLoginEmail(email: string): void {
  try {
    if (!isValidEmail(email)) {
      sessionStorage.removeItem(KEY);
      return;
    }
    sessionStorage.setItem(KEY, JSON.stringify({ email }));
  } catch {
    // Sign-in still works when storage is unavailable.
  }
}

export function takeLoginEmail(): string | undefined {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === null) return;
    sessionStorage.removeItem(KEY);
    const value = JSON.parse(raw);
    return isValidEmail(value?.email) ? value.email : undefined;
  } catch {
    return undefined;
  }
}
