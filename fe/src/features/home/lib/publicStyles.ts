// Shared class recipes for the public pages (landing, pricing, blog, docs, legal).
// Consumers may append layout utilities (grid, gap, margin, alignment) but must
// not override colour or type. Combine with `cn(a, b)` or a template string with
// a space, never `a + b`.

/** The landing page's primary button: 50px tall, lime, sentence-case label. */
export const LANDING_CTA_CLASS =
  "min-h-[50px] rounded-xl px-[26px] text-[17px] font-semibold " +
  "bg-primary text-primary-foreground hover:bg-[hsl(var(--landing-lime-hover))] " +
  "max-[560px]:w-full";

export const LANDING_FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/** Active chip (theme + language): tint + inset 2px ring in primary-ink (6.26:1 light, 8.50:1 dark). */
export const LANDING_CHIP_ACTIVE =
  "bg-[hsl(var(--landing-lime-tint))] font-semibold shadow-[inset_0_0_0_2px_hsl(var(--primary-ink))]";
export const LANDING_CHIP_IDLE = "shadow-[inset_0_0_0_1px_hsl(var(--border))]";

export const PUBLIC_CONTAINER = "mx-auto w-full max-w-[1180px] px-6";
export const PUBLIC_READING = "mx-auto w-full max-w-[760px] px-6";
/** Compare tables. */
export const PUBLIC_WIDE_READING = "mx-auto w-full max-w-[896px] px-6";
export const PUBLIC_HERO = "pb-12 pt-10 md:pb-16 md:pt-14 max-[560px]:pt-6";
/** The shipped landing H1, used for every public H1. */
export const PUBLIC_H1 =
  "text-balance text-[clamp(32px,4vw,52px)] font-bold leading-[1.08] tracking-[-0.022em] max-[560px]:text-[28px]";
export const PUBLIC_LEAD =
  "text-[clamp(17px,1.5vw,20px)] leading-[1.55] text-[hsl(var(--landing-ink-secondary))]";
export const PUBLIC_SECTION = "py-16 md:py-24";
export const PUBLIC_SECTION_BAND = "bg-muted py-[72px] max-[560px]:py-12";
export const PUBLIC_H2 =
  "text-balance text-[clamp(28px,3.2vw,40px)] font-bold leading-[1.15] tracking-[-0.02em]";
export const PUBLIC_H3_FEATURE =
  "text-[clamp(24px,2.2vw,28px)] font-bold leading-[1.2] tracking-[-0.015em]";
/** Legal pages only. */
export const PUBLIC_H3 = "text-[20px] font-semibold leading-snug";
export const PUBLIC_BODY =
  "text-lg leading-[1.6] text-[hsl(var(--landing-ink-secondary))]";
export const PUBLIC_SMALL = "text-[15px] leading-[1.5] text-muted-foreground";
/** Labels and check icons are the only places text-primary-ink is used. No uppercase. */
export const PUBLIC_LABEL = "text-[15px] font-semibold text-primary-ink";
export const PUBLIC_CARD =
  "rounded-[14px] border bg-card shadow-[shadow:var(--landing-shadow)]";
export const PUBLIC_CTA = LANDING_CTA_CLASS;
export const PUBLIC_SECONDARY_CTA =
  "min-h-[50px] rounded-xl border border-input bg-card px-[26px] text-[17px] font-semibold text-foreground hover:bg-accent max-[560px]:w-full";
/** Body links: underlined, foreground. */
export const PUBLIC_INLINE_LINK = `font-medium text-foreground underline underline-offset-2 hover:text-primary-ink ${LANDING_FOCUS}`;
/**
 * Code sits on its own surface: --muted is within 1.1:1 of the page in both
 * themes, so a muted block read as part of the page behind a faint 1px line.
 * The surface is 1.2:1+ against the page and its border 3.4:1+.
 */
export const PUBLIC_CODE_SURFACE = "bg-[hsl(var(--landing-code-surface))]";
export const PUBLIC_CODE_BORDER = "border-[hsl(var(--landing-code-border))]";
export const PUBLIC_CODE_BLOCK = `max-w-full overflow-x-auto rounded-[10px] border ${PUBLIC_CODE_BORDER} ${PUBLIC_CODE_SURFACE} p-4 font-mono text-[13px] leading-relaxed text-foreground`;
export const PUBLIC_INLINE_CODE = `rounded ${PUBLIC_CODE_SURFACE} px-1.5 py-0.5 font-mono text-[0.9em] text-foreground`;
/**
 * The same code surface for Markdown rendered with `prose`. Written out in
 * full, not built from the constants above: Tailwind only generates classes it
 * finds literally in the source, and a `prose-code:` prefix cannot be added at
 * runtime.
 */
export const PUBLIC_PROSE_CODE =
  "[--tw-prose-pre-bg:hsl(var(--landing-code-surface))] " +
  "prose-pre:border prose-pre:border-[hsl(var(--landing-code-border))] " +
  "prose-code:rounded prose-code:bg-[hsl(var(--landing-code-surface))]";
/** Line length for a list or text block that sits on the wide PUBLIC_CONTAINER column. */
export const PUBLIC_READING_MEASURE = "max-w-[760px]";
