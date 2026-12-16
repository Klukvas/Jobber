import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { jobsService } from "@/services/jobsService";
import { useCurrentFormSession } from "@/shared/hooks/useCurrentFormSession";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { FIELD_LIMITS } from "@/shared/lib/fieldLimits";
import type { OnboardingStore } from "./useTailorOnboarding";

import { jobTitle } from "./jobTitle";

export function JobStep({
  store,
  jobId,
  onPending,
  pending,
}: {
  store: OnboardingStore;
  jobId?: string;
  onPending: (busy: boolean) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const client = useQueryClient();
  const current = useCurrentFormSession();
  const busy = useRef(false);
  const [description, setDescription] = useState("");
  const [titleDraft, setTitle] = useState<string>();
  const [url, setUrl] = useState("");
  const [failed, setFailed] = useState(false);
  const title = titleDraft ?? jobTitle(description);
  async function submit() {
    const saved = store.read();
    if (busy.current || !saved.builderId) return;
    busy.current = true;
    onPending(true);
    setFailed(false);
    try {
      let id = saved.jobId;
      if (!id) {
        const job = await jobsService.create({
          title: title.trim(),
          description: description.trim(),
          url: url.trim() || undefined,
        });
        id = job.id;
        store.createdJob(id);
      }
      await client.invalidateQueries({ queryKey: ["jobs"] });
      if (!current()) return;
      store.handOff();
      navigate(
        `/app/jobs/${encodeURIComponent(id)}?tailoringSource=${encodeURIComponent(saved.builderId)}`,
      );
    } catch {
      if (current()) setFailed(true);
    } finally {
      busy.current = false;
      if (current()) onPending(false);
    }
  }
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {!jobId && (
        <fieldset disabled={pending} className="space-y-3">
          <label className="block">
            {t("tailorOnboarding.jobText")}
            <textarea
              required
              maxLength={20000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 block min-h-32 w-full rounded-md border p-2"
            />
          </label>
          <p className="text-sm text-muted-foreground">
            {t("tailorOnboarding.links")}
          </p>
          <label className="block">
            {t("tailorOnboarding.jobTitle")}
            <Input
              required
              maxLength={FIELD_LIMITS.title}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </label>
          <label className="block">
            {t("tailorOnboarding.url")}
            <Input
              type="url"
              maxLength={FIELD_LIMITS.url}
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </label>
        </fieldset>
      )}
      {failed && <p role="alert">{t("tailorOnboarding.createFailed")}</p>}
      <Button
        type="submit"
        disabled={pending || (!jobId && (!description.trim() || !title.trim()))}
      >
        {t("tailorOnboarding.continue")}
      </Button>
    </form>
  );
}
