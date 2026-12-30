import { CoverLetterTextEditor } from "@/features/cover-letter/components/CoverLetterTextEditor";
import { useTopmostEscape } from "@/shared/hooks/useTopmostEscape";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ChevronDown,
  Download,
  Eye,
  Loader2,
  Redo2,
  Sparkles,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/shared/ui/Button";
import { Input } from "@/shared/ui/Input";
import { Sheet } from "@/shared/ui/Sheet";
import { ApiError } from "@/services/api";
import { useCoverLetterStore } from "@/stores/coverLetterStore";
import {
  enqueueOutgoingCoverLetterSave,
  fetchCoverLetterDocument,
  reconcileLoadedCoverLetter,
} from "@/features/cover-letter/lib/coverLetterDocumentSync";
import { coverLetterQueryKeys } from "@/features/cover-letter/lib/coverLetterQueryKeys";
import { useAutoSaveCoverLetter } from "@/features/cover-letter/hooks/useAutoSaveCoverLetter";
import { useExportCoverLetterPDF } from "@/features/cover-letter/hooks/useExportCoverLetterPDF";
import { useExportCoverLetterDOCX } from "@/features/cover-letter/hooks/useExportCoverLetterDOCX";
import { useUndoRedoCoverLetter } from "@/features/cover-letter/hooks/useUndoRedoCoverLetter";
import {
  CoverLetterPreview,
  CoverLetterFullscreenPreview,
} from "@/features/cover-letter/components/CoverLetterPreview";
import { CoverLetterSaveIndicator } from "@/features/cover-letter/components/CoverLetterSaveIndicator";
import { CoverLetterAIPanel } from "@/features/cover-letter/components/CoverLetterAIPanel";
import { useCoverLetterAIPanelState } from "@/features/cover-letter/hooks/useCoverLetterAIPanelState";
import { CoverLetterTemplateThumbnail } from "@/features/cover-letter/components/CoverLetterTemplateThumbnail";
import {
  CoverLetterTemplatePickerModal,
  COVER_LETTER_TEMPLATES,
} from "@/features/cover-letter/components/CoverLetterTemplatePickerModal";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { cn } from "@/shared/lib/utils";
import { FIELD_LIMITS } from "@/shared/lib/fieldLimits";
import {
  showSuccessNotification,
  showErrorNotification,
} from "@/shared/lib/notifications";

const HEX_PARTIAL_REGEX = /^#[0-9a-fA-F]{0,6}$/;
const HEX_COMPLETE_REGEX = /^#[0-9a-fA-F]{6}$/;

const FREE_FONTS = ["Georgia", "Arial", "Times New Roman"];
const PREMIUM_FONTS = [
  "Roboto",
  "Open Sans",
  "Lato",
  "Montserrat",
  "Poppins",
  "Inter",
  "Merriweather",
  "PT Serif",
  "Source Sans Pro",
  "Nunito",
  "Raleway",
  "Playfair Display",
];

const FONT_SIZES = [
  { label: "S", value: 10 },
  { label: "M", value: 12 },
  { label: "L", value: 14 },
  { label: "XL", value: 16 },
] as const;

const PRESET_COLORS = [
  "#2563eb",
  "#1d4ed8",
  "#3b82f6",
  "#0ea5e9",
  "#0891b2",
  "#059669",
  "#16a34a",
  "#65a30d",
  "#ca8a04",
  "#ea580c",
  "#dc2626",
  "#e11d48",
  "#db2777",
  "#9333ea",
  "#7c3aed",
  "#4f46e5",
  "#1e293b",
  "#334155",
  "#475569",
  "#64748b",
  "#78716c",
  "#57534e",
  "#44403c",
  "#292524",
  "#171717",
  "#000000",
  "#0f172a",
  "#1e3a5f",
  "#14532d",
  "#7f1d1d",
];

export default function CoverLetterEditorPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const setCoverLetter = useCoverLetterStore((s) => s.setCoverLetter);
  const coverLetter = useCoverLetterStore((s) => s.coverLetter);
  const updateField = useCoverLetterStore((s) => s.updateField);
  const updateFields = useCoverLetterStore((s) => s.updateFields);
  const markDirty = useCoverLetterStore((s) => s.markDirty);
  const setSaveStatus = useCoverLetterStore((s) => s.setSaveStatus);
  const [mobileMode, setMobileMode] = useState<"edit" | "preview">("edit");
  const [showAI, setShowAI] = useState(false);
  const [showFullPreview, setShowFullPreview] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);
  const [showColorDropdown, setShowColorDropdown] = useState(false);
  const [localColorInput, setLocalColorInput] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const colorDropdownRef = useRef<HTMLDivElement>(null);
  const colorTriggerRef = useRef<HTMLButtonElement>(null);
  const closeColorDropdown = useCallback(() => {
    setShowColorDropdown(false);
    colorTriggerRef.current?.focus();
  }, []);
  useTopmostEscape(showColorDropdown, colorDropdownRef, closeColorDropdown);

  const isDesktop = useMediaQuery("(min-width: 1024px)");
  // Shared by the desktop column and the mobile sheet below, so crossing the
  // breakpoint moves the panel without discarding an unapplied AI draft.
  const aiPanelState = useCoverLetterAIPanelState(coverLetter?.id);

  usePageMeta({ titleKey: "coverLetter.editor", noindex: true });
  const { flush } = useAutoSaveCoverLetter();
  const exportPDF = useExportCoverLetterPDF();
  const exportDOCX = useExportCoverLetterDOCX();
  const { undo, redo, canUndo, canRedo } = useUndoRedoCoverLetter();

  // The same key factory the auto-save queue invalidates through, so a stored
  // save and the entry this editor reads can never drift apart. The fetch goes
  // through the sync module as well, which dates the request so a response
  // that predates a save of this client's cannot replace it.
  const { isLoading, error, data } = useQuery({
    queryKey: coverLetterQueryKeys.detail(id ?? ""),
    queryFn: () => fetchCoverLetterDocument(id!),
    enabled: !!id,
  });

  useEffect(() => {
    if (!data) return;

    // Opening another letter from here changes the route parameter without
    // unmounting this page, so the auto-save unmount flush never runs. The
    // letter on its way out is handed to its queue first, while the store
    // still holds it.
    enqueueOutgoingCoverLetterSave(data.id);

    // Edits typed while the payload was being fetched, the draft a failed save
    // left behind, and a cache entry older than this editor's own last save are
    // all reconciled here — the raw payload used to replace them.
    const { coverLetter: reconciled, unsaved } =
      reconcileLoadedCoverLetter(data);
    setCoverLetter(reconciled);
    useCoverLetterStore.temporal.getState().clear();

    // `setCoverLetter` opens the letter as stored, so unsaved work has to be
    // marked dirty again for auto-save to retry it.
    if (unsaved !== "none") markDirty();
    if (unsaved === "failed") setSaveStatus("error");
  }, [data, setCoverLetter, markDirty, setSaveStatus]);

  useEffect(() => {
    if (!showColorDropdown) return;
    const handler = (e: MouseEvent) => {
      if (
        colorDropdownRef.current &&
        !colorDropdownRef.current.contains(e.target as Node)
      ) {
        setShowColorDropdown(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [showColorDropdown]);

  const handleToggleAI = useCallback(() => setShowAI((v) => !v), []);
  const handleCloseAI = useCallback(() => setShowAI(false), []);
  const handleTogglePreview = useCallback(
    () => setShowFullPreview((v) => !v),
    [],
  );
  const handleClosePreview = useCallback(() => setShowFullPreview(false), []);

  const handleRetrySave = useCallback(() => {
    void flush().catch(() => {
      // The failure is already on screen through saveStatus.
    });
  }, [flush]);

  /**
   * Stores everything the editor holds before the server renders the letter.
   *
   * The export runs from the stored document, so exporting mid-debounce used
   * to hand the customer the previous version of their letter.
   */
  const syncBeforeExport = useCallback(async (): Promise<boolean> => {
    setIsSyncing(true);
    try {
      await flush();
      return true;
    } catch {
      return false;
    } finally {
      setIsSyncing(false);
    }
  }, [flush]);

  const handleExportPDF = useCallback(async () => {
    if (!coverLetter) return;

    if (!(await syncBeforeExport())) {
      showErrorNotification(t("coverLetter.saveFailed"));
      return;
    }

    exportPDF.mutate(coverLetter.id, {
      onSuccess: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${coverLetter.title || "cover-letter"}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showSuccessNotification(t("coverLetter.exported"));
      },
      onError: (err) => {
        showErrorNotification(
          err instanceof Error ? err.message : t("common.error"),
        );
      },
    });
  }, [coverLetter, exportPDF, syncBeforeExport, t]);

  const handleExportDOCX = useCallback(async () => {
    if (!coverLetter) return;

    if (!(await syncBeforeExport())) {
      showErrorNotification(t("coverLetter.saveFailed"));
      return;
    }

    exportDOCX.mutate(coverLetter.id, {
      onSuccess: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `${coverLetter.title || "cover-letter"}.docx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showSuccessNotification(t("coverLetter.exportedDOCX"));
      },
      onError: (err) => {
        showErrorNotification(
          err instanceof Error ? err.message : t("common.error"),
        );
      },
    });
  }, [coverLetter, exportDOCX, syncBeforeExport, t]);

  if (isLoading) {
    return (
      <div className="flex h-[calc(100vh-8rem)] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  // Opening a letter again refetches it, and a refetch that fails leaves
  // `error` set next to a payload this editor already has. Reporting that the
  // letter does not exist would be wrong then — and would take away a document
  // whose save may still be on its way. Only the server saying the letter is
  // gone, or not this customer's, is final.
  const letterIsGone =
    error instanceof ApiError && (error.status === 404 || error.status === 403);
  if (!coverLetter || (error && (letterIsGone || !data))) {
    return (
      <div className="flex h-[calc(100vh-8rem)] flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">{t("coverLetter.notFound")}</p>
        <Button
          variant="outline"
          onClick={() => navigate("/app/cover-letters")}
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          {t("coverLetter.backToList")}
        </Button>
      </div>
    );
  }

  const currentTemplate =
    COVER_LETTER_TEMPLATES.find((tmpl) => tmpl.id === coverLetter.template) ??
    COVER_LETTER_TEMPLATES[0];

  return (
    <div className="flex h-[calc(100vh-8rem)] flex-col">
      {/* Top bar: back + title + actions */}
      <div className="flex items-center justify-between border-b px-4 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/app/cover-letters")}
            aria-label={t("coverLetter.backToList")}
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Input
            aria-label={t("coverLetter.fields.title")}
            value={coverLetter.title}
            onChange={(e) => updateField("title", e.target.value)}
            // The API rejects a longer title, and autosave then failed with
            // nothing but "Save failed".
            maxLength={FIELD_LIMITS.title}
            className="h-11 min-w-0 w-full border-transparent bg-transparent text-lg font-semibold hover:border-input focus:border-input sm:w-64"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleTogglePreview}
            aria-label={t("coverLetter.preview")}
          >
            <Eye className="h-4 w-4" />
            <span className="hidden sm:inline">{t("coverLetter.preview")}</span>
          </Button>
          <Button
            variant={showAI ? "default" : "outline"}
            size="sm"
            onClick={handleToggleAI}
            aria-label={t("coverLetter.ai.title")}
          >
            <Sparkles className="h-4 w-4" />
            <span className="hidden sm:inline">
              {t("coverLetter.ai.title")}
            </span>
          </Button>
          <CoverLetterSaveIndicator onRetry={handleRetrySave} />
        </div>
      </div>

      {/* Design toolbar */}
      <div className="relative flex flex-wrap items-center gap-2 border-b px-4 py-2">
        {/* Template picker — opens modal */}
        <button
          onClick={() => setShowTemplateModal(true)}
          aria-label={t("coverLetter.design.template")}
          className="min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex items-center gap-2 rounded-md border px-3 py-1.5 text-sm transition-colors hover:bg-accent"
        >
          <CoverLetterTemplateThumbnail
            templateId={coverLetter.template}
            accentColor={coverLetter.primary_color}
          />
          <span className="hidden sm:inline">
            {t(currentTemplate.labelKey)}
          </span>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
        </button>

        <div className="h-6 w-px bg-border" />

        {/* Font family */}
        <select
          aria-label={t("coverLetter.fields.fontFamily")}
          value={coverLetter.font_family}
          onChange={(e) => updateField("font_family", e.target.value)}
          className="h-11 rounded-md border border-input bg-background px-2 text-sm"
        >
          <optgroup label={t("coverLetter.design.freeFonts")}>
            {FREE_FONTS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </optgroup>
          <optgroup label={t("coverLetter.design.premiumFonts")}>
            {PREMIUM_FONTS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </optgroup>
        </select>

        <div className="h-6 w-px bg-border" />

        {/* Font size */}
        <div className="flex">
          {FONT_SIZES.map((size) => (
            <button
              key={size.value}
              onClick={() => updateFields({ font_size: size.value })}
              className={cn(
                "min-h-11 min-w-11 border px-2.5 py-1 text-xs font-medium transition-colors first:rounded-l-md last:rounded-r-md",
                (coverLetter.font_size ?? 12) === size.value
                  ? "border-primary bg-primary/10 text-primary-ink"
                  : "border-input hover:bg-accent",
              )}
            >
              {size.label}
            </button>
          ))}
        </div>

        <div className="h-6 w-px bg-border" />

        {/* Color picker */}
        <div ref={colorDropdownRef} className="relative">
          <button
            ref={colorTriggerRef}
            onClick={() => setShowColorDropdown((v) => !v)}
            aria-label={t("coverLetter.design.color")}
            aria-expanded={showColorDropdown}
            className={cn(
              "min-h-11 min-w-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm transition-colors hover:bg-accent",
              showColorDropdown && "border-primary bg-accent",
            )}
          >
            <span
              className="h-4 w-4 rounded-full border border-black/10"
              style={{ backgroundColor: coverLetter.primary_color }}
            />
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
          </button>

          {showColorDropdown && (
            <div className="absolute left-0 top-full z-50 mt-1 w-64 rounded-lg border bg-popover p-3 shadow-lg">
              <div className="flex flex-wrap gap-1.5">
                {PRESET_COLORS.map((color) => (
                  <button
                    key={color}
                    onClick={() => {
                      updateFields({ primary_color: color });
                      closeColorDropdown();
                    }}
                    className={cn(
                      "h-6 w-6 rounded-full border-2 transition-transform hover:scale-110",
                      coverLetter.primary_color === color
                        ? "border-foreground ring-2 ring-primary ring-offset-1"
                        : "border-transparent",
                    )}
                    style={{ backgroundColor: color }}
                    aria-label={color}
                  />
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="color"
                  value={coverLetter.primary_color}
                  onChange={(e) =>
                    updateFields({ primary_color: e.target.value })
                  }
                  className="h-7 w-8 cursor-pointer rounded border-none p-0"
                />
                <Input
                  value={localColorInput || coverLetter.primary_color}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!HEX_PARTIAL_REGEX.test(val)) return;
                    setLocalColorInput(val);
                    if (HEX_COMPLETE_REGEX.test(val)) {
                      updateFields({ primary_color: val });
                    }
                  }}
                  onFocus={() => setLocalColorInput(coverLetter.primary_color)}
                  onBlur={() => setLocalColorInput("")}
                  className="h-7 w-24 font-mono text-xs"
                  maxLength={7}
                />
              </div>
            </div>
          )}
        </div>

        <div className="h-6 w-px bg-border" />

        {/* Undo / Redo */}
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={undo}
          disabled={!canUndo}
          aria-label={t("coverLetter.undo")}
          title={t("coverLetter.undo")}
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={redo}
          disabled={!canRedo}
          aria-label={t("coverLetter.redo")}
          title={t("coverLetter.redo")}
        >
          <Redo2 className="h-4 w-4" />
        </Button>

        <div className="h-6 w-px bg-border" />

        {/* Export PDF */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleExportPDF()}
          aria-label={t("coverLetter.exportPDF")}
          className="min-h-11"
          disabled={exportPDF.isPending || isSyncing}
        >
          <Download className="h-4 w-4" />
          <span>PDF</span>
        </Button>

        {/* Export DOCX */}
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleExportDOCX()}
          aria-label={t("coverLetter.exportDOCX")}
          className="min-h-11"
          disabled={exportDOCX.isPending || isSyncing}
        >
          <Download className="h-4 w-4" />
          <span>DOCX</span>
        </Button>
      </div>

      {/* Main area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Preview */}
        <div
          className={cn(
            "flex-1 overflow-y-auto bg-accent dark:bg-muted/30",
            showAI && isDesktop && "flex-initial w-[calc(100%-320px)]",
          )}
        >
          {!isDesktop && (
            <div className="flex gap-2 border-b bg-background px-4 py-2">
              <Button variant={mobileMode === "edit" ? "default" : "outline"} onClick={() => setMobileMode("edit")} aria-pressed={mobileMode === "edit"}>{t("coverLetter.editText")}</Button>
              <Button variant={mobileMode === "preview" ? "default" : "outline"} onClick={() => setMobileMode("preview")} aria-pressed={mobileMode === "preview"}>{t("coverLetter.preview")}</Button>
            </div>
          )}
          {!isDesktop && mobileMode === "edit" ? <CoverLetterTextEditor /> : <CoverLetterPreview editable={isDesktop} />}
        </div>

        {/* AI Panel — desktop (>= lg) */}
        {showAI && isDesktop && (
          <div className="w-[320px] min-w-[320px] overflow-y-auto border-l bg-background">
            <div className="flex items-center justify-between border-b px-4 py-2">
              <h2 className="text-sm font-semibold">
                {t("coverLetter.ai.title")}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleCloseAI}
                aria-label={t("common.close")}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="p-4">
              <CoverLetterAIPanel key={coverLetter.id} state={aiPanelState} />
            </div>
          </div>
        )}
      </div>

      {/* Fullscreen Preview */}
      <CoverLetterFullscreenPreview
        open={showFullPreview}
        onClose={handleClosePreview}
      />

      {/* Template picker modal */}
      <CoverLetterTemplatePickerModal
        isOpen={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
      />

      {/* Mobile sheet for AI panel (< lg) */}
      {!isDesktop && (
        <Sheet
          open={showAI}
          onOpenChange={(open) => {
            if (!open) handleCloseAI();
          }}
          title={t("coverLetter.ai.title")}
        >
          <CoverLetterAIPanel key={coverLetter.id} state={aiPanelState} />
        </Sheet>
      )}
    </div>
  );
}
