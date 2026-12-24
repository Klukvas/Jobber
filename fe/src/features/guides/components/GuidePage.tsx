import { FromTheBlog } from "@/features/blog/components/FromTheBlog";
import { Link } from "react-router-dom";
import { ReadingPage } from "@/features/compare/components/ReadingPage";
import {
  CLAUDE_SETUP_URL,
  MCP_ENDPOINT,
  CLAUDE_CODE_COMMAND,
} from "@/features/mcp/connector";
import {
  LANDING_FOCUS,
  PUBLIC_BODY,
  PUBLIC_CARD,
  PUBLIC_CODE_BLOCK,
  PUBLIC_H2,
  PUBLIC_INLINE_CODE,
  PUBLIC_INLINE_LINK,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import type { Guide } from "../guides";

export function GuidePage({ guide }: { guide: Guide }) {
  return (
    <ReadingPage
      page={guide}
      path={`/guides/${guide.slug}`}
      articleDate={guide.checkedOn}
      notes={
        <p className="text-sm text-muted-foreground">
          Claude is a trademark of Anthropic. Cursopus is not affiliated with
          Anthropic.
        </p>
      }
    >
      {guide.steps.map(({ heading, body, prompt, code, toolNames }, i) => (
        <section key={heading} className="space-y-4">
          <h2 className={PUBLIC_H2}>
            {i + 1}. {heading}
          </h2>
          <p className={PUBLIC_BODY}>{body}</p>
          {prompt && (
            <blockquote className="border-l-4 border-primary bg-muted p-5">
              {prompt}
            </blockquote>
          )}
          {code && (
            <>
              <p>Connector address</p>
              <pre
                tabIndex={0}
                aria-label="Connector address"
                className={cn(PUBLIC_CODE_BLOCK, LANDING_FOCUS)}
              >
                <code>{MCP_ENDPOINT}</code>
              </pre>
              <p>Claude Code command</p>
              <pre
                tabIndex={0}
                aria-label="Claude Code command"
                className={cn(PUBLIC_CODE_BLOCK, LANDING_FOCUS)}
              >
                <code>{CLAUDE_CODE_COMMAND}</code>
              </pre>
              <p>
                <a
                  className={cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center")}
                  href={CLAUDE_SETUP_URL}
                  rel="nofollow noopener noreferrer"
                >
                  Claude Help Center: Set up custom connectors
                </a>{" "}
                (checked {guide.checkedOn})
              </p>
              <Link
                className={cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center")}
                to="/docs/mcp"
              >
                Read the connector setup instructions
              </Link>
            </>
          )}
          {toolNames && (
            <div className="flex flex-wrap gap-2">
              {toolNames.map((tool) => (
                <code className={PUBLIC_INLINE_CODE} key={tool}>
                  {tool}
                </code>
              ))}
            </div>
          )}
        </section>
      ))}
      <aside className={cn(PUBLIC_CARD, "p-5")}>
        <h2 className="text-xl font-bold">Connector limits</h2>
        <ul className="my-4 list-disc space-y-2 pl-5">
          {guide.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
        <Link
          className={cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center")}
          to="/pricing"
        >
          Compare Free and Pro
        </Link>
      </aside>
      <section>
        <h2 className="text-xl font-bold">Related reading</h2>
        {guide.related.map(({ to, label }) => (
          <div key={to}>
            <Link
              className={cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center")}
              to={to}
            >
              {label}
            </Link>
          </div>
        ))}
      </section>
      {guide.slug === "tailor-resume-with-claude" && (
        <FromTheBlog clusters={["ai-job-search", "resumes"]} className="" />
      )}
    </ReadingPage>
  );
}
