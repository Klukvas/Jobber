import { FromTheBlog } from "@/features/blog/components/FromTheBlog";
import { Link } from "react-router-dom";
import { ReadingPage } from "@/features/compare/components/ReadingPage";
import {
  CLAUDE_SETUP_URL,
  MCP_ENDPOINT,
  CLAUDE_CODE_COMMAND,
} from "@/features/mcp/connector";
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
        <section key={heading} className="max-w-3xl space-y-4">
          <h2 className="text-2xl font-bold">
            {i + 1}. {heading}
          </h2>
          <p>{body}</p>
          {prompt && (
            <blockquote className="border-l-4 border-primary bg-muted/50 p-5">
              {prompt}
            </blockquote>
          )}
          {code && (
            <>
              <p>Connector address</p>
              <pre
                tabIndex={0}
                aria-label="Connector address"
                className="overflow-x-auto rounded-md border bg-muted/50 p-4 text-sm"
              >
                <code>{MCP_ENDPOINT}</code>
              </pre>
              <p>Claude Code command</p>
              <pre
                tabIndex={0}
                aria-label="Claude Code command"
                className="overflow-x-auto rounded-md border bg-muted/50 p-4 text-sm"
              >
                <code>{CLAUDE_CODE_COMMAND}</code>
              </pre>
              <p>
                <a
                  className="inline-flex min-h-11 items-center text-primary-ink underline"
                  href={CLAUDE_SETUP_URL}
                  rel="nofollow noopener noreferrer"
                >
                  Claude Help Center: Set up custom connectors
                </a>{" "}
                (checked {guide.checkedOn})
              </p>
              <Link
                className="inline-flex min-h-11 items-center text-primary-ink underline"
                to="/docs/mcp"
              >
                Read the connector setup instructions
              </Link>
            </>
          )}
          {toolNames && (
            <div className="flex flex-wrap gap-2">
              {toolNames.map((tool) => (
                <code className="rounded bg-muted px-2 py-1 text-sm" key={tool}>
                  {tool}
                </code>
              ))}
            </div>
          )}
        </section>
      ))}
      <aside className="rounded-lg border bg-muted/40 p-5">
        <h2 className="text-xl font-bold">Connector limits</h2>
        <ul className="my-4 list-disc space-y-2 pl-5">
          {guide.limits.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
        <Link
          className="inline-flex min-h-11 items-center text-primary-ink underline"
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
              className="inline-flex min-h-11 items-center text-primary-ink underline"
              to={to}
            >
              {label}
            </Link>
          </div>
        ))}
      </section>
      {guide.slug === "tailor-resume-with-claude" && (
        <FromTheBlog clusters={["ai-job-search", "resumes"]} />
      )}
    </ReadingPage>
  );
}
