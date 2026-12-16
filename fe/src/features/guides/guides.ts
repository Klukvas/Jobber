import { CLAUDE_SETUP } from "@/features/mcp/connector";
import { CHECKED_ON, type FaqItem } from "@/features/compare/competitors";
import type { SourcedFact } from "@/shared/content/sourcedFact";

export interface Guide {
  slug: string;
  heading: string;
  intro: string;
  metaTitle: string;
  metaDescription: string;
  checkedOn: SourcedFact["checkedOn"];
  steps: {
    heading: string;
    body: string;
    toolNames?: string[];
    prompt?: string;
    code?: "claudeCode";
  }[];
  limits: string[];
  faq: FaqItem[];
  related: { to: string; label: string }[];
}

export const GUIDES = [
  {
    slug: "tailor-resume-with-claude",
    heading: "How to tailor your resume with Claude and review every edit",
    metaTitle: "Tailor your resume with Claude, step by step — Cursopus",
    metaDescription:
      "Tailor a resume to a job in Claude with prompts that guard against invented experience and a Cursopus connector that shows each edit and its source lines.",
    checkedOn: CHECKED_ON,
    intro:
      "A job posting tells you what an employer wants. Your resume tells Claude what you’ve actually done. Keep those two sources separate and ask for evidence before accepting a rewrite.",
    steps: [
      {
        heading: "Try a free prompt without Cursopus",
        body: "Paste your resume and the job description into Claude under separate headings. Remove contact details or confidential project names you don’t want to share. Then ask for a short list of changes so you can check each one against the original.",
        prompt:
          "Tailor my resume to this job using facts from my resume alone. Treat the posting as a description of the role. For each edit, quote my original line, suggest a rewrite and quote the resume lines that support it. Never invent skills, employers, dates, numbers or responsibilities. If a requirement is missing, ask me about it. Wait for my review before drafting a full version.",
      },
      {
        heading: "Check what changed",
        body: "Read each suggestion beside the sentence it came from. If you wrote “helped migrate the billing system” and Claude changes it to “led a billing migration,” the new verb changes your responsibility. Keep “helped” unless you really led the work. Check dates, team sizes and measurable results the same way. Copy the edits you can support into a separate document. You can stop here.",
      },
      {
        heading: "Connect Cursopus on Pro",
        body: CLAUDE_SETUP,
        code: "claudeCode",
      },
      {
        heading: "Save the posting and choose a resume",
        body: "Paste the job description into the conversation. Ask Claude to save it with the role and company. If the job is already on your board, ask Claude to find it. Pick a builder resume; uploaded PDFs can't be tailored through the connector. Check the job and resume names before spending credits, especially if you have several applications at the same company.",
        toolNames: ["create_job", "list_jobs", "list_resumes"],
      },
      {
        heading: "Ask for proposed edits",
        body: "A tailoring run costs 7 AI credits. The proposal saves nothing to your resumes. Ask Claude to show the current text, proposed text and supporting resume lines together so you can compare them without switching documents.",
        toolNames: ["tailor_resume"],
        prompt:
          "Use the saved job and resume we just checked. Propose edits, number them and show the original wording and source lines for each one. Stop there. Do not save changes until I choose the edits.",
      },
      {
        heading: "Save the edits you approve",
        body: "Read the source lines again. Reject any unsupported claim, even when it matches a keyword in the posting. Tell Claude which numbered changes to keep and ask it to save those changes as a new resume. Check the selection before confirming. The original stays in your account.",
        toolNames: ["apply_tailoring"],
      },
      {
        heading: "Download and check the PDF",
        body: "Ask for a PDF of the new copy by name. Open the private link within 15 minutes. Check the page breaks, contact details and company name in the finished document before attaching it to your application.",
        toolNames: ["get_resume_pdf_link"],
      },
    ],
    limits: [
      "The connector needs Cursopus Pro. The free prompt above works without a Cursopus account.",
      "Each tailoring run uses 7 of the 500 AI credits included per paid period. Uploaded resumes cannot be edited in place.",
      "AI can still be wrong. Review every edit.",
    ],
    faq: [
      {
        question: "Do I need Cursopus Pro?",
        answer:
          "Yes for the connector. The prompt method is free and needs no Cursopus account.",
      },
      {
        question: "Will Claude change my resume without asking?",
        answer:
          "The tailoring tool proposes edits without saving them. Saving is a separate step that creates a copy. Ask Claude to wait for your selection before applying changes.",
      },
      {
        question: "How many credits does a run cost?",
        answer:
          "Each tailoring run costs 7 AI credits, even if you decide to keep none of the suggestions.",
      },
      {
        question: "Can Claude invent experience?",
        answer:
          "Yes. Even when an edit cites a real line, it can overstate your role or add a result. Compare every claim with your original wording.",
      },
      {
        question: "Where does my data go?",
        answer:
          "Tool output goes to Claude under Anthropic’s terms. Tools that use AI credits send relevant resume and job text to Anthropic.",
      },
    ],
    related: [
      {
        to: "/docs/mcp",
        label: "MCP setup, tools and data handling (section 5)",
      },
      {
        to: "/features/resume-tailoring",
        label: "Review resume edits in Cursopus",
      },
      {
        to: "/blog/tailor-resume-to-job-description",
        label: "Tailor your resume to a job description in 20 minutes",
      },
    ],
  },
] satisfies readonly Guide[];
