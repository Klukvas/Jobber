import { PUBLIC_CARD } from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { ThemedImage } from "@/shared/ui/ThemedImage";

interface BrowserMockupProps {
  readonly url: string;
  readonly src: string;
  /** A dark-theme shot; without it the light one is dimmed in the dark theme. */
  readonly darkSrc?: string;
  readonly srcSet?: string;
  readonly darkSrcSet?: string;
  readonly sizes?: string;
  readonly alt: string;
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  /** The above-the-fold hero shot: fetched eagerly with high priority. */
  readonly priority?: boolean;
}

const WINDOW_DOTS = ["close", "minimize", "zoom"] as const;

/** A screenshot in a themed browser frame; follows the page's light or dark tokens. */
export function BrowserMockup({
  url,
  src,
  darkSrc,
  srcSet,
  darkSrcSet,
  sizes,
  alt,
  width,
  height,
  className,
  priority = false,
}: BrowserMockupProps) {
  return (
    <div className={cn(PUBLIC_CARD, "overflow-hidden", className)}>
      <div className="flex items-center gap-2 border-b border-[hsl(var(--landing-line-soft))] bg-muted px-4 py-2.5">
        {WINDOW_DOTS.map((dot) => (
          <div key={dot} className="h-2.5 w-2.5 rounded-full bg-border" />
        ))}
        <div className="ml-3 flex-1 truncate rounded bg-background px-3 py-0.5 text-[11px] text-muted-foreground">
          {url}
        </div>
      </div>
      {darkSrc ? (
        <ThemedImage
          src={src}
          darkSrc={darkSrc}
          srcSet={srcSet}
          darkSrcSet={darkSrcSet}
          sizes={sizes}
          priority={priority}
          alt={alt}
          width={width}
          height={height}
          className="block h-auto w-full"
        />
      ) : (
        <img
          src={src}
          srcSet={srcSet}
          sizes={srcSet ? sizes : undefined}
          alt={alt}
          width={width}
          height={height}
          className="block h-auto w-full dark:brightness-[.92]"
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
        />
      )}
    </div>
  );
}
