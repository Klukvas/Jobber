import { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { cn } from '@/shared/lib/utils';
import { PUBLIC_PROSE_CODE } from '@/features/home/lib/publicStyles';

interface BlogArticleProps {
  readonly content: string;
}

// Strip the first H1 line from markdown — the page header already renders it
function stripFirstH1(md: string): string {
  return md.replace(/^# .+$/m, '').trimStart();
}

// Scrollable code blocks and tables need a keyboard stop so their overflow is
// reachable without a mouse. Applied to sanitized output: only static tags are
// rewritten, so no author-controlled text is introduced.
function makeScrollRegionsFocusable(html: string): string {
  return html.replace(/<(pre|table)(?=[\s>])/g, '<$1 tabindex="0"');
}

export function BlogArticle({ content }: BlogArticleProps) {
  const html = useMemo(
    () =>
      makeScrollRegionsFocusable(
        DOMPurify.sanitize(
          marked.parse(stripFirstH1(content), { async: false }),
        ),
      ),
    [content],
  );

  // Table rules take the code border (3.43:1 light, 3.70:1 dark): --border
  // is decorative at 1.27:1 and 1.96:1, too faint to follow a row by.
  return (
    <article
      className={cn(PUBLIC_PROSE_CODE, `prose prose-lg max-w-none [overflow-wrap:anywhere]
        [--tw-prose-body:hsl(var(--landing-ink-secondary))]
        [--tw-prose-headings:hsl(var(--foreground))]
        [--tw-prose-lead:hsl(var(--landing-ink-secondary))]
        [--tw-prose-links:hsl(var(--foreground))]
        [--tw-prose-bold:hsl(var(--foreground))]
        [--tw-prose-counters:hsl(var(--primary-ink))]
        [--tw-prose-bullets:hsl(var(--primary-ink))]
        [--tw-prose-hr:hsl(var(--border))]
        [--tw-prose-quotes:hsl(var(--foreground))]
        [--tw-prose-quote-borders:hsl(var(--primary))]
        [--tw-prose-captions:hsl(var(--muted-foreground))]
        [--tw-prose-code:hsl(var(--foreground))]
        [--tw-prose-pre-code:hsl(var(--foreground))]
        [--tw-prose-th-borders:hsl(var(--landing-code-border))]
        [--tw-prose-td-borders:hsl(var(--landing-code-border))]
        prose-headings:font-semibold prose-headings:tracking-tight
        prose-h2:mt-10 prose-h2:mb-4 prose-h2:text-[28px] prose-h2:leading-[1.2] prose-h2:border-b prose-h2:pb-2 prose-h2:border-border
        prose-h3:mt-8 prose-h3:mb-3 prose-h3:text-[20px]
        prose-p:leading-relaxed
        prose-a:font-medium prose-a:underline prose-a:underline-offset-2 hover:prose-a:text-primary-ink
        prose-blockquote:border-l-primary prose-blockquote:bg-muted prose-blockquote:py-1 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:not-italic
        [&_blockquote>p]:my-3
        [&_blockquote_p]:before:content-none [&_blockquote_p]:after:content-none
        [&_:is(pre,table):focus-visible]:outline-none
        [&_:is(pre,table):focus-visible]:shadow-[0_0_0_2px_hsl(var(--background)),0_0_0_4px_hsl(var(--ring))]
        prose-li:marker:text-primary-ink
        prose-code:px-1.5 prose-code:py-0.5 prose-code:text-sm prose-code:font-normal prose-code:before:content-none prose-code:after:content-none
        prose-pre:rounded-lg prose-pre:overflow-x-auto
        [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:border-0
        [&_th]:[overflow-wrap:break-word] [&_td]:[overflow-wrap:break-word]
        prose-table:block prose-table:max-w-full prose-table:overflow-x-auto
        prose-img:max-w-full prose-img:h-auto prose-img:rounded-lg
        [&_ul:has(>li>input[type=checkbox])]:pl-0
        [&_li:has(>input[type=checkbox])]:relative [&_li:has(>input[type=checkbox])]:list-none [&_li:has(>input[type=checkbox])]:pl-7
        [&_input[type=checkbox]]:absolute [&_input[type=checkbox]]:left-0 [&_input[type=checkbox]]:top-[0.45em] [&_input[type=checkbox]]:m-0
        [&_input[type=checkbox]]:size-4 [&_input[type=checkbox]]:appearance-none
        [&_input[type=checkbox]]:rounded-[4px] [&_input[type=checkbox]]:border-[1.5px]
        [&_input[type=checkbox]]:border-[hsl(var(--landing-code-border))]
        [&_input[type=checkbox]:checked]:border-[hsl(var(--primary-ink))]`)}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
