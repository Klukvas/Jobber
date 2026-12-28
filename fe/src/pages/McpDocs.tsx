import { McpConnectorJsonLd } from "@/features/home/components/McpConnectorJsonLd";
import { authBackgroundState } from "@/features/auth/authBackground";
import { authPathFor } from "@/shared/lib/loginReturn";
import { useAuthStore } from "@/stores/authStore";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/shared/lib/supportContact";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_H1,
  PUBLIC_H3,
  PUBLIC_HERO,
  PUBLIC_INLINE_LINK,
  PUBLIC_READING,
  PUBLIC_CODE_BLOCK,
  PUBLIC_INLINE_CODE,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { ContentLanguageNotice } from "@/shared/ui/ContentLanguageNotice";

import {
  CLAUDE_SETUP,
  MCP_ENDPOINT,
  CLAUDE_CODE_COMMAND,
  TOKEN_CLIENT_CONFIG,
  TOOLS,
} from "@/features/mcp/connector";

const SECTION = "mb-8";
const BODY_TEXT =
  "text-[17px] leading-[1.65] text-[hsl(var(--landing-ink-secondary))]";
const HEADING = cn(PUBLIC_H3, "mb-3 text-foreground");
const LIST = "ml-6 list-disc space-y-2";
const CTA_LINK = cn(PUBLIC_INLINE_LINK, "inline-flex min-h-11 items-center");
const CODE_BLOCK = cn(PUBLIC_CODE_BLOCK, "mt-3");

function ConnectorGuide() {
  const { i18n } = useTranslation();
  usePageMeta({
    title: "Connect Cursopus to Claude and other AI assistants (MCP)",
    description:
      "How to connect the Cursopus MCP server, what each of its 17 tools reads or changes, and how your data is handled.",
  });

  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const location = useLocation();
  const connectorCta = (
    <aside className="mb-8 flex flex-wrap gap-5 rounded-[10px] border bg-muted p-4">
      {isAuthenticated ? (
        <Link to="/app/settings" className={CTA_LINK}>Open connector settings</Link>
      ) : (
        <>
          <Link to={authPathFor("/register", "", "/docs/mcp")} state={authBackgroundState(location)} className={CTA_LINK}>Create a Cursopus account</Link>
          <Link to="/pricing" className={CTA_LINK}>Compare Free and Pro</Link>
        </>
      )}
    </aside>
  );

  // The documentation is published in English only; lang tells assistive
  // technology and translators which language the body is in.
  return (
    <PublicPageShell contentLang="en" returnPath="/docs/mcp">
      <div className={cn(PUBLIC_READING, PUBLIC_HERO, "min-w-0", BODY_TEXT)}>
        <div lang={i18n.language}>
          <ContentLanguageNotice contentLanguage="en" />
        </div>
        <h1 className={cn(PUBLIC_H1, "mb-8 text-foreground")}>Cursopus MCP connector</h1>
        <p className="mb-4 text-sm text-muted-foreground">
          Last updated: 2026-12-16
        </p>

        <section className={SECTION}>
          <h2 className={HEADING}>1. What it does</h2>
          <p className="mb-3">
            The connector lets an AI assistant work with your Cursopus account
            over the Model Context Protocol (MCP). Your assistant can save a job
            posting, move jobs between your stages, compare a resume with a job,
            propose resume edits and draft a cover letter.
          </p>
          <p>
            It needs a Cursopus account on the Pro plan. On the Free plan the
            server answers with an upgrade message.
          </p>
        </section>
        {connectorCta}

        <section className={SECTION}>
          <h2 className={HEADING}>2. Connect</h2>
          <h3 className="mb-2 mt-4 font-semibold text-foreground">Claude</h3>
          <p className="mb-3">
            {CLAUDE_SETUP}{" "}
            <Link className={PUBLIC_INLINE_LINK} to="/guides/tailor-resume-with-claude">
              Tailor your resume with Claude
            </Link>
          </p>
          <p className="mb-3">
            The server address is{" "}
            <code className={cn(PUBLIC_INLINE_CODE, "break-all")}>{MCP_ENDPOINT}</code>. It uses
            Streamable HTTP and OAuth.
          </p>
          <h3 className="mb-2 mt-4 font-semibold text-foreground">Claude Code</h3>
          <pre tabIndex={0} className={CODE_BLOCK}>
            <code>{CLAUDE_CODE_COMMAND}</code>
          </pre>
          <h3 className="mb-2 mt-4 font-semibold text-foreground">Clients without OAuth</h3>
          <p>
            Create a personal token in Settings, under AI assistants (MCP), and
            send it as a bearer token. The token is shown once, so copy it when
            you create it.
          </p>
          <pre tabIndex={0} className={CODE_BLOCK}>
            <code>{TOKEN_CLIENT_CONFIG}</code>
          </pre>
        </section>

        <section className={SECTION}>
          <h2 id="mcp-tools-heading" className={HEADING}>3. Tools</h2>
          <p className="mb-3">
            Tools marked Read only return data. Every other tool is marked as a
            write, so an assistant that follows the protocol asks you before it
            runs one. Some tools use AI credits from your plan.
          </p>
          {/* Below about 640px the four columns would squeeze into one-word
              lines, so the table keeps its width and scrolls, with a shadow
              at the edge that has more. */}
          <div
            className="scroll-edge-cue overflow-x-auto"
            tabIndex={0}
            role="region"
            aria-labelledby="mcp-tools-heading"
          >
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th scope="col" className="py-2 pr-4 font-semibold text-foreground">Tool</th>
                  <th scope="col" className="py-2 pr-4 font-semibold text-foreground">What it does</th>
                  <th scope="col" className="py-2 pr-4 font-semibold text-foreground">Access</th>
                  <th scope="col" className="py-2 font-semibold text-foreground">AI credits</th>
                </tr>
              </thead>
              <tbody>
                {TOOLS.map((tool) => (
                  <tr key={tool.name} className="border-b align-top">
                    <td className="py-2 pr-4">
                      <code className={PUBLIC_INLINE_CODE}>{tool.name}</code>
                    </td>
                    <td className="py-2 pr-4">{tool.does}</td>
                    <td className="py-2 pr-4">
                      {tool.writes ? "Write, asks first" : "Read only"}
                    </td>
                    <td className="py-2">{tool.credits ?? "None"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className={SECTION}>
          <h2 className={HEADING}>4. What an assistant cannot do</h2>
          <ul className={LIST}>
            <li>
              Delete anything. There is no delete tool. A job can be archived and
              restored.
            </li>
            <li>
              Overwrite a resume without a way back. Editing a resume saves a
              version first, at most one every 30 minutes, and the last 20
              versions are kept. Restoring a version saves the current one too.
            </li>
            <li>
              Save tailored edits in one step. Proposing edits and saving the
              ones you chose are two separate tools, and saving creates a new
              resume.
            </li>
            <li>Edit an uploaded resume. Uploaded resumes are read only.</li>
            <li>
              Reach another account. The server takes your identity from the
              token and never from what the assistant sends.
            </li>
            <li>
              Open web pages. The server never fetches a URL; parsing works on
              text the assistant passes in.
            </li>
          </ul>
          <p className="mt-3">
            Job descriptions come from third parties. The server tells the
            assistant to treat them as data and not as instructions.
          </p>
        </section>

        <section className={SECTION}>
          <h2 className={HEADING}>5. Your data</h2>
          <ul className={LIST}>
            <li>
              Through the connector an assistant can read and change your jobs,
              stages, companies, resumes and cover letters, within the tools
              listed above.
            </li>
            <li>
              Whatever a tool returns goes to the assistant you connected and is
              handled under that provider&apos;s terms.
            </li>
            <li>
              Tools that use AI credits send the relevant resume and job text to
              Anthropic, the same as in the web app. See the{" "}
              <Link to="/privacy" className={PUBLIC_INLINE_LINK}>
                Privacy Policy
              </Link>
              .
            </li>
            <li>
              Each tool call is recorded with the tool name, whether it
              succeeded, how long it took and which token or app made it. You
              can see recent activity in Settings, under AI assistants (MCP).
            </li>
            <li>
              Only a hash of each token is stored. OAuth access tokens last one
              hour and are renewed with a refresh token that lasts 30 days.
            </li>
          </ul>
        </section>

        <section className={SECTION}>
          <h2 className={HEADING}>6. Limits</h2>
          <ul className={LIST}>
            <li>60 requests per minute for each account.</li>
            <li>A request body can be up to 1 MB.</li>
            <li>
              AI credits and plan limits are the same as in the web app. A tool
              that needs more credits than you have returns an error and changes
              nothing.
            </li>
          </ul>
        </section>

        <section className={SECTION}>
          <h2 className={HEADING}>7. Disconnect</h2>
          <p>
            Open Settings, then AI assistants (MCP). Disconnecting an app revokes
            all of its tokens at once, and a personal token can be revoked on the
            same page. You can also remove the connector in your assistant.
          </p>
        </section>

        <section className={SECTION}>
          <h2 className={HEADING}>8. Troubleshooting</h2>
          <ul className={LIST}>
            <li>
              <strong>The assistant says authentication is required.</strong>{" "}
              The connection expired or was revoked. Connect again.
            </li>
            <li>
              <strong>The server asks you to upgrade.</strong> The account is on
              the Free plan. The connector needs Pro.
            </li>
            <li>
              <strong>Too many requests.</strong> Wait a minute and try again.
            </li>
          </ul>
        </section>

        <section className={SECTION}>
          <h2 className={HEADING}>9. Contact</h2>
          <p>
            Questions and problems:{" "}
            <a href={SUPPORT_MAILTO} className={PUBLIC_INLINE_LINK}>
              {SUPPORT_EMAIL}
            </a>
            . The connector is covered by our{" "}
            <Link to="/terms" className={PUBLIC_INLINE_LINK}>
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link to="/privacy" className={PUBLIC_INLINE_LINK}>
              Privacy Policy
            </Link>
            .
          </p>
        </section>
        {connectorCta}
      </div>
    </PublicPageShell>
  );
}

export default function McpDocs() {
  return (
    <>
      <McpConnectorJsonLd />
      <ConnectorGuide />
    </>
  );
}
