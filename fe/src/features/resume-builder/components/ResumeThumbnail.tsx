import { useCallback, useRef, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { resumeBuilderService } from "@/services/resumeBuilderService";
import { resumeQueryKeys } from "@/shared/lib/resumeQueryKeys";
import type { FullResumeDTO } from "@/shared/types/resume-builder";
import { TEMPLATE_MAP } from "../lib/templateRegistry";
import { ProfessionalTemplate } from "./preview/ProfessionalTemplate";
import { ResumePreviewProvider } from "./preview/ResumePreviewContext";

const A4_WIDTH_PX = 793;

interface ResumeThumbnailProps {
  readonly resumeId: string;
  readonly templateId: string;
}

export function ResumeThumbnail({
  resumeId,
  templateId,
}: ResumeThumbnailProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.25);
  const [visible, setVisible] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  const refetchedForMissing = useRef(false);

  // All cards share one batch request, made once the first card scrolls into
  // view. It never writes the editor's per-resume entry: the editor relies on
  // its own tracked fetch (see `fetchResumeDocument`).
  const selectResume = useCallback(
    (resumes: FullResumeDTO[]) =>
      resumes.find((resume) => resume.id === resumeId) ?? null,
    [resumeId],
  );
  const { data, refetch } = useQuery({
    queryKey: resumeQueryKeys.builderThumbnails(),
    queryFn: () => resumeBuilderService.listFull(),
    staleTime: 5 * 60 * 1000,
    enabled: visible,
    select: selectResume,
  });

  // A resume created after the batch was loaded (another tab, a tailoring run)
  // is missing from it: ask again once, joining any refetch already running.
  useEffect(() => {
    if (data !== null || refetchedForMissing.current) return;
    refetchedForMissing.current = true;
    void refetch({ cancelRefetch: false });
  }, [data, refetch]);

  useEffect(() => {
    if (visible || !containerRef.current) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(containerRef.current);

    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!containerRef.current) return;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 300;
      setScale(width / A4_WIDTH_PX);
    });
    observer.observe(containerRef.current);

    return () => observer.disconnect();
  }, []);

  const TemplateComponent = TEMPLATE_MAP[templateId] ?? ProfessionalTemplate;

  if (!data) {
    return (
      <div
        ref={containerRef}
        className="h-36 animate-pulse rounded-md bg-accent"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative h-36 overflow-hidden rounded-md border bg-white text-black"
    >
      <ResumePreviewProvider value={data}>
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: A4_WIDTH_PX,
            transformOrigin: "top left",
            transform: `scale(${scale})`,
            fontFamily: data.font_family,
            padding: `${data.margin_top}px ${data.margin_right}px ${data.margin_bottom}px ${data.margin_left}px`,
            lineHeight: `${data.spacing}%`,
            pointerEvents: "none",
          }}
        >
          <TemplateComponent editable={false} />
        </div>
      </ResumePreviewProvider>
    </div>
  );
}
