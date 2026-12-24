import { useMemo } from 'react';
import { marked } from 'marked';
import DOMPurify from 'dompurify';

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

  return (
    <article
      className="prose prose-lg max-w-none [overflow-wrap:anywhere]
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
        [--tw-prose-pre-bg:hsl(var(--landing-code-surface))]
        [--tw-prose-th-borders:hsl(var(--border))]
        [--tw-prose-td-borders:hsl(var(--border))]
        prose-headings:font-semibold prose-headings:tracking-tight
        prose-h2:mt-10 prose-h2:mb-4 prose-h2:text-[28px] prose-h2:leading-[1.2] prose-h2:border-b prose-h2:pb-2 prose-h2:border-border
        prose-h3:mt-8 prose-h3:mb-3 prose-h3:text-[20px]
        prose-p:leading-relaxed
        prose-a:font-medium prose-a:underline prose-a:underline-offset-2 hover:prose-a:text-primary-ink
        prose-blockquote:border-l-primary prose-blockquote:bg-muted prose-blockquote:py-1 prose-blockquote:px-4 prose-blockquote:rounded-r-lg prose-blockquote:not-italic
        [&_blockquote>p]:my-3
        [&_:is(pre,table):focus-visible]:outline-none
        [&_:is(pre,table):focus-visible]:shadow-[0_0_0_2px_hsl(var(--background)),0_0_0_4px_hsl(var(--ring))]
        prose-li:marker:text-primary-ink
        prose-code:rounded prose-code:border prose-code:border-border prose-code:bg-[hsl(var(--landing-code-surface))] prose-code:px-1.5 prose-code:py-0.5 prose-code:text-sm prose-code:font-normal prose-code:before:content-none prose-code:after:content-none
        prose-pre:border prose-pre:border-[hsl(var(--landing-code-border))] prose-pre:rounded-lg prose-pre:overflow-x-auto
        [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_pre_code]:border-0
        [&_th]:[overflow-wrap:break-word] [&_td]:[overflow-wrap:break-word]
        prose-table:block prose-table:max-w-full prose-table:overflow-x-auto
        prose-img:max-w-full prose-img:h-auto prose-img:rounded-lg"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
