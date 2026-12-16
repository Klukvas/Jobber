import { SUPPORT_EMAIL } from "@/shared/lib/supportContact";
import { CHECKED_ON, fact } from "./competitors";

export const HUB = {
  heading: "Cursopus, Huntr and Teal compared",
  metaTitle: "Compare job trackers: Cursopus, Huntr and Teal",
  metaDescription:
    "Cursopus, Huntr and Teal side by side: free limits, paid prices, tailoring and tracking, with sources. Pick by how you job search.",
  intro:
    "Start with the part of your search that takes the most time. A tracker that helps you follow up with 80 employers may be a different choice from one you use to check every line of a dozen applications.",
  choices: [
    [
      "A long search on a budget",
      "Teal lets you track unlimited jobs for free. Huntr gives you room for 100 and includes 2 tailored resumes.",
    ],
    [
      "Lots of application forms",
      "Huntr includes autofill on every plan. Cursopus autofills from a builder resume for free. Reading an uploaded PDF for autofill uses 7 AI credits.",
    ],
    [
      "A week of applications",
      "If you have your shortlist ready, Teal’s $13 option covers 7 days. Compare the 30-day rate before paying for several weeks.",
    ],
    [
      "Checking each resume edit",
      "Cursopus puts suggested wording beside the lines it draws on. You can also work from Claude with Cursopus Pro.",
    ],
  ],
  simplify: fact(
    "https://help.simplify.jobs/articles/8107058-use-simplify-in-claude-chatgpt-codex-grok-and-gemini-mcp",
    "Simplify offers a job-search connector for AI assistants with a free tier.",
  ),
  faq: [
    {
      question: "Which paid plan costs less?",
      answer:
        "It depends on the term. Cursopus Pro costs $24 per month, Huntr Pro costs $40 per month and Teal+ costs $29 per 30 days. See the table for shorter and longer billing options.",
    },
    {
      question: "Which free plan gives me the most room?",
      answer:
        "Teal offers unlimited tracking and resumes. Huntr includes 2 tailored resumes. Cursopus gives you 30 one-time credits, enough for about 4 tailoring runs at 7 credits each.",
    },
    {
      question: "Which tracker works with AI assistants?",
      answer:
        "Cursopus Pro connects to Claude through MCP. Simplify also offers a connector with a free tier.",
    },
    {
      question: "How current are these comparisons?",
      answer: `We checked the public pages on ${CHECKED_ON}. Prices and limits can change. Please send corrections to ${SUPPORT_EMAIL}.`,
    },
  ],
};

const huntr = "https://huntr.co/pricing";
const teal = "https://tealhq.com/pricing";
const pricing = "https://cursopus.com/pricing";
export const SUMMARY_ROWS = [
  {
    topic: "Paid price",
    cells: [
      fact(pricing, "$24/month"),
      fact(
        huntr,
        "$40/month, $90 for 3 months or $160 for 6 months ($26.66/month)",
      ),
      fact(teal, "$29 for 30 days, $13 for 7 days or $79 for 90 days"),
    ],
  },
  {
    topic: "Free tracking",
    cells: [
      fact(pricing, "25 jobs"),
      fact(huntr, "100 jobs"),
      fact(teal, "Unlimited jobs"),
    ],
  },
  {
    topic: "Tracker",
    cells: [
      fact("https://cursopus.com/features/applications", "Kanban board"),
      fact(
        "https://help.huntr.co/en/articles/13413245-the-job-board",
        "Kanban boards",
      ),
      fact("https://tealhq.com/tools/job-tracker", "Table grouped by stage"),
    ],
  },
  {
    topic: "Tailoring review",
    cells: [
      fact(
        "https://cursopus.com/features/resume-tailoring",
        "Edits with supporting resume lines",
      ),
      fact(
        "https://huntr.co/product/resume-tailor",
        "Toggles with notes and a live score",
      ),
      fact(
        "https://help.tealhq.com/en/articles/14435726",
        "Master resume and keyword matching",
      ),
    ],
  },
  {
    topic: "Autofill",
    cells: [
      fact(
        "https://cursopus.com/features/applications",
        "Free from a builder resume; 7 credits from a PDF",
      ),
      fact(huntr, "Every plan"),
      fact(
        "https://tealhq.com/tool/job-search-chrome-extension",
        "Not listed on the extension page",
      ),
    ],
  },
  {
    topic: "Assistant connector",
    cells: [
      fact("https://cursopus.com/docs/mcp", "Claude on Pro"),
      fact("https://docs.huntr.co", "MCP not listed in the API docs"),
      null,
    ],
  },
].map(({ topic, cells }) => ({
  topic,
  cells: cells.map((cell) => (cell ? [cell] : [])),
}));
