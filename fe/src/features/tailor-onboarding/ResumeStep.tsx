import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { resumeBuilderService } from "@/services/resumeBuilderService";
import { resumeQueryKeys } from "@/shared/lib/resumeQueryKeys";
import {
  pdfError,
  useResumeImport,
} from "@/features/resume-builder/useResumeImport";
import { useCurrentFormSession } from "@/shared/hooks/useCurrentFormSession";
import { Button } from "@/shared/ui/Button";
import type { OnboardingStore } from "./useTailorOnboarding";

type Props = {
  store: OnboardingStore;
  builderId?: string;
  onPending: (busy: boolean) => void;
  onBlocked: (key: string) => void;
};

export function ResumeStep({ store, builderId, onPending, onBlocked }: Props) {
  const { t } = useTranslation();
  const current = useCurrentFormSession();
  const builders = useQuery({
    queryKey: resumeQueryKeys.builderList(),
    queryFn: () => resumeBuilderService.list(),
  });
  const [picked, setPicked] = useState(builderId);
  const [mode, setMode] = useState<"text" | "pdf">("text");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File>();
  const [fileError, setFileError] = useState<string>();
  const { importResume, error, isImporting, isChecking } = useResumeImport({
    async onImported(id, listReady) {
      store.rememberResume(id);
      await listReady;
      if (current()) store.selectResume(id);
    },
    onError(key, code) {
      if (
        [
          "credits.exhausted",
          "credits.budgetReached",
          "ai.unavailable",
        ].includes(key)
      )
        onBlocked(key);
      else if (code === "PLAN_LIMIT_REACHED") void builders.refetch();
    },
  });
  const limited = error?.code === "PLAN_LIMIT_REACHED";
  const picker = !!builderId || !!builders.data?.length || limited;
  const selected = picked ?? builders.data?.[0]?.id;
  const visibleError = mode === "pdf" && fileError ? fileError : error?.key;
  async function submit() {
    if (picker) {
      if (selected) store.selectResume(selected);
      return;
    }
    const input = mode === "text" ? text : file;
    if (!input) return;
    onPending(true);
    try {
      await importResume(input);
    } finally {
      onPending(false);
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-sm">{t("tailorOnboarding.credits")}</p>
      {builders.isLoading ? (
        <p role="status">{t("common.loading")}</p>
      ) : builders.isError && !builderId ? (
        <Button onClick={() => void builders.refetch()}>
          {t("common.tryAgain")}
        </Button>
      ) : (
        <fieldset disabled={isImporting} className="space-y-3">
          {picker ? (
            <>
              <legend>{t("tailorOnboarding.choose")}</legend>
              {limited && <p role="alert">{t("tailorOnboarding.limit")}</p>}
              {builders.data?.map((b) => (
                <label key={b.id} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="resume"
                    checked={selected === b.id}
                    onChange={() => setPicked(b.id)}
                  />
                  {b.title}
                </label>
              ))}
            </>
          ) : (
            <>
              <div className="flex gap-2">
                {(["text", "pdf"] as const).map((tab) => (
                  <Button
                    key={tab}
                    variant="outline"
                    aria-pressed={mode === tab}
                    onClick={() => setMode(tab)}
                  >
                    {t(
                      tab === "text"
                        ? "resumeBuilder.import.pasteText"
                        : "resumeBuilder.import.uploadPdf",
                    )}
                  </Button>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                {t("tailorOnboarding.docx")}
              </p>
              {mode === "text" ? (
                <label className="block">
                  {t("resumeBuilder.import.resumeText")}
                  <textarea
                    className="mt-1 block min-h-32 w-full rounded-md border p-2"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                </label>
              ) : (
                <label className="block">
                  {t("resumeBuilder.import.uploadPdf")}
                  <input
                    className="block w-full"
                    type="file"
                    accept=".pdf,application/pdf"
                    onChange={(e) => {
                      const next = e.target.files?.[0];
                      const invalid = next && pdfError(next);
                      setFileError(invalid);
                      setFile(invalid ? undefined : next);
                    }}
                  />
                </label>
              )}
              {visibleError && <p role="alert">{t(visibleError)}</p>}
            </>
          )}
          <Button
            disabled={
              isImporting ||
              isChecking ||
              (picker ? !selected : mode === "text" ? !text.trim() : !file)
            }
            onClick={() => void submit()}
          >
            {t(
              isImporting
                ? "resumeBuilder.import.importing"
                : "tailorOnboarding.continue",
            )}
          </Button>
        </fieldset>
      )}
    </div>
  );
}
