import { useCurrentFormSession } from "@/shared/hooks/useCurrentFormSession";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { resumesService } from "@/services/resumesService";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/shared/ui/Dialog";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Label } from "@/shared/ui/Label";
import { Checkbox } from "@/shared/ui/Checkbox";
import {
  showSuccessNotification,
  showErrorNotification,
} from "@/shared/lib/notifications";
import { Loader2 } from "lucide-react";
import type { ResumeDTO } from "@/shared/types/api";
import { FIELD_LIMITS } from "@/shared/lib/fieldLimits";

interface EditResumeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resume: ResumeDTO;
}

// Inner content component that resets state when key changes
function ModalContent({
  resume,
  onOpenChange,
}: Omit<EditResumeModalProps, "open">) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const isCurrentSession = useCurrentFormSession();
  const [title, setTitle] = useState(resume.title);
  const [fileUrl, setFileUrl] = useState(resume.file_url || "");
  const [isActive, setIsActive] = useState(resume.is_active);

  const updateMutation = useMutation({
    mutationFn: (data: {
      title?: string;
      file_url?: string | null;
      is_active?: boolean;
    }) => resumesService.update(resume.id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["resumes"] });
      if (!isCurrentSession()) return;
      showSuccessNotification(t("resumes.updateSuccess"));
      onOpenChange(false);
    },
    onError: (error: Error) => {
      if (!isCurrentSession()) return;
      showErrorNotification(error?.message || t("resumes.updateError"));
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (updateMutation.isPending) return;

    const updateData: {
      title: string;
      file_url?: string | null;
      is_active: boolean;
    } = {
      title,
      is_active: isActive,
    };

    // Only include file_url for external resumes
    if (resume.storage_type === "external" && fileUrl !== (resume.file_url ?? "")) {
      updateData.file_url = fileUrl;
    }

    updateMutation.mutate(updateData);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("resumes.edit")}</DialogTitle>
        <DialogDescription>{t("resumes.editDescription")}</DialogDescription>
      </DialogHeader>
      <form onSubmit={handleSubmit}>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="edit-title">{t("resumes.titleLabel")} *</Label>
            <Input
              id="edit-title"
              maxLength={FIELD_LIMITS.title}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("resumes.titlePlaceholder")}
              required
            />
          </div>

          {/* Storage Type Indicator */}
          <div className="space-y-2">
            <Label>{t("resumes.storageType")}</Label>
            <div className="text-sm text-muted-foreground">
              {resume.storage_type === "s3" ? (
                <div className="flex items-center gap-2 px-3 py-2 bg-accent dark:bg-muted rounded-md">
                  <span className="font-medium">
                    {t("resumes.cloudStorage")}
                  </span>
                  <span className="text-xs">
                    • {t("resumes.fileCannotBeChanged")}
                  </span>
                </div>
              ) : (
                <span className="px-3 py-2 bg-accent dark:bg-muted rounded-md inline-block">
                  {t("resumes.externalUrl")}
                </span>
              )}
            </div>
          </div>

          {/* File URL - Only editable for external resumes */}
          {resume.storage_type === "external" && (
            <div className="space-y-2">
              <Label htmlFor="edit-fileUrl">{t("resumes.fileUrlEditLabel")} ({t("common.optional")})</Label>
              <Input
                id="edit-fileUrl"
                maxLength={FIELD_LIMITS.url}
                type="url"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder={t("resumes.fileUrlPlaceholder")}
              />
              <p className="text-xs text-muted-foreground">
                {t("resumes.leaveEmptyToRemove")}
              </p>
            </div>
          )}

          <div className="flex items-center space-x-2">
            <Checkbox
              id="edit-isActive"
              checked={isActive}
              onCheckedChange={(checked) => setIsActive(checked as boolean)}
            />
            <Label htmlFor="edit-isActive" className="cursor-pointer">
              {t("resumes.markAsActive")}
            </Label>
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t("common.loading")}
              </>
            ) : (
              t("common.save")
            )}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function EditResumeModal({
  open,
  onOpenChange,
  resume,
}: EditResumeModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onClose={() => onOpenChange(false)}>
        {/* Key prop resets the form state when resume changes */}
        <ModalContent
          key={`${resume.id}-${open}`}
          resume={resume}
          onOpenChange={onOpenChange}
        />
      </DialogContent>
    </Dialog>
  );
}
