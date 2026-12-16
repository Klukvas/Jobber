import { FIELD_LIMITS } from "@/shared/lib/fieldLimits";

export function jobTitle(text: string) {
  return (
    text
      .split(/\r?\n/)
      .find((line) => line.trim())
      ?.trim()
      .slice(0, FIELD_LIMITS.title) ?? ""
  );
}
