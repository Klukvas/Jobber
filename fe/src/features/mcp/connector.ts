export const CLAUDE_SETUP =
  "In Claude, open the Connectors page (Customize, then Connectors). Click + Add, choose Add custom connector, paste the address below and click Continue, then Add. Sign in to Cursopus and approve access. On a Team or Enterprise plan, an owner adds the connector first; you then click Connect. If you use Claude Code, run the command below instead.";
export const CLAUDE_SETUP_URL =
  "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp";
export const MCP_ENDPOINT = "https://cursopus.com/api/mcp";
export const CLAUDE_CODE_COMMAND = `claude mcp add --transport http cursopus ${MCP_ENDPOINT}`;
export const TOKEN_CLIENT_CONFIG = JSON.stringify(
  {
    mcpServers: {
      cursopus: {
        url: MCP_ENDPOINT,
        headers: { Authorization: "Bearer <YOUR_TOKEN>" },
      },
    },
  },
  null,
  2,
);

interface ToolRow {
  readonly name: string;
  readonly does: string;
  readonly writes: boolean;
  readonly credits?: string;
}

// Mirrors the tools registered in be/modules/mcp. `writes` is the inverse of
// the server's readOnlyHint, so this table and the confirmation prompts agree.
export const TOOLS: readonly ToolRow[] = [
  {
    name: "list_stages",
    does: "Lists your pipeline stages in order.",
    writes: false,
  },
  {
    name: "list_jobs",
    does: "Lists your jobs, with filters and paging.",
    writes: false,
  },
  {
    name: "get_job",
    does: "Reads one job with its full description.",
    writes: false,
  },
  {
    name: "create_job",
    does: "Saves a job to your pipeline and can create its company.",
    writes: true,
  },
  {
    name: "move_job",
    does: "Moves a job to another of your stages.",
    writes: true,
  },
  { name: "archive_job", does: "Archives or restores a job.", writes: true },
  {
    name: "list_resumes",
    does: "Lists your builder resumes and uploaded resumes.",
    writes: false,
  },
  {
    name: "get_resume",
    does: "Reads a builder resume with its sections.",
    writes: false,
  },
  {
    name: "update_resume_section",
    does: "Edits one section of a builder resume.",
    writes: true,
  },
  {
    name: "list_resume_snapshots",
    does: "Lists the saved versions of a resume.",
    writes: false,
  },
  {
    name: "restore_resume_snapshot",
    does: "Restores a saved version of a resume.",
    writes: true,
  },
  {
    name: "parse_job_page",
    does: "Turns page text you supply into a job draft without saving it.",
    writes: true,
    credits: "2",
  },
  {
    name: "tailor_resume",
    does: "Proposes edits to a resume for one job. Nothing is saved.",
    writes: true,
    credits: "7",
  },
  {
    name: "apply_tailoring",
    does: "Saves the edits you selected as a new resume. The original stays.",
    writes: true,
  },
  {
    name: "generate_cover_letter",
    does: "Creates a cover letter for a saved job.",
    writes: true,
    credits: "5",
  },
  {
    name: "check_match",
    does: "Compares an uploaded resume with a job.",
    writes: true,
    credits: "5, none for a cached result",
  },
  {
    name: "get_resume_pdf_link",
    does: "Exports a resume to PDF and returns a private link valid for 15 minutes.",
    writes: true,
  },
];
