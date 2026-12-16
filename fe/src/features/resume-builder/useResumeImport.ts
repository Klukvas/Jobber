import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAIConsentSignal } from "@/shared/hooks/useAIConsentSignal";
import { useCurrentFormSession } from "@/shared/hooks/useCurrentFormSession";
import {
  useAIAvailability,
  aiErrorKey,
} from "@/shared/hooks/useAIAvailability";
import { isAIActionCancelled } from "@/shared/lib/aiCredits";
import { resumeQueryKeys } from "@/shared/lib/resumeQueryKeys";
import { resumeBuilderService } from "@/services/resumeBuilderService";
import { ApiError } from "@/services/api";

export function pdfError(file: File) {
  if (file.size > 5 * 1024 * 1024) return "resumeBuilder.import.fileTooLarge";
  if (file.type !== "application/pdf")
    return "resumeBuilder.import.invalidFileType";
}

export function useResumeImport({
  onImported,
  onError,
}: {
  onImported: (id: string, listReady: Promise<void>) => void | Promise<void>;
  onError?: (key: string, code?: string) => void;
}) {
  const { unavailable, isChecking, markUnavailable } = useAIAvailability();
  const client = useQueryClient();
  const current = useCurrentFormSession();
  const signal = useAIConsentSignal();
  const pending = useRef(false);
  const [isImporting, setImporting] = useState(false);
  const [error, setError] = useState<{ key: string; code?: string } | null>(
    null,
  );

  async function importResume(input: string | File, title?: string) {
    if (
      pending.current ||
      unavailable ||
      isChecking ||
      (typeof input === "string" && !input.trim())
    )
      return;
    pending.current = true;
    setImporting(true);
    setError(null);
    try {
      const options = { consentSignal: signal() };
      const name = title?.trim() || undefined;
      const result =
        typeof input === "string"
          ? await resumeBuilderService.importFromText(
              { text: input.trim(), title: name },
              options,
            )
          : await resumeBuilderService.importFromPDF(input, name, options);
      void client.invalidateQueries({ queryKey: ["subscription"] });
      const listReady = client.invalidateQueries({
        queryKey: resumeQueryKeys.builderList(),
      });
      if (current()) await onImported(result.id, listReady);
    } catch (cause) {
      if (!current() || isAIActionCancelled(cause)) return;
      markUnavailable(cause);
      const key = aiErrorKey(cause);
      const code = cause instanceof ApiError ? cause.code : undefined;
      setError({ key, code });
      onError?.(key, code);
    } finally {
      pending.current = false;
      if (current()) setImporting(false);
    }
  }
  return {
    importResume,
    isImporting,
    error,
    clearError: () => setError(null),
    unavailable,
    isChecking,
  };
}
