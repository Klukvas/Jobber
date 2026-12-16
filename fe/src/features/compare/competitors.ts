import type { SourcedFact } from "@/shared/content/sourcedFact";

export const CHECKED_ON = "2026-12-16";
export function fact(sourceUrl: string, text: string): SourcedFact {
  return { text, sourceUrl, checkedOn: CHECKED_ON };
}
export type FaqItem = { question: string; answer: string };
export type ComparisonRow = {
  topic: string;
  cursopus: SourcedFact;
  competitor: SourcedFact[];
};
export interface Competitor {
  slug: string;
  name: string;
  officialUrl: string;
  metaTitle: string;
  metaDescription: string;
  heading: string;
  intro: string;
  rows: ComparisonRow[];
  theyAreBetter: SourcedFact[];
  pickThemIf: string[];
  pickCursopusIf: string[];
  faq: FaqItem[];
}

const pricing = "https://cursopus.com/pricing";
const docs = "https://cursopus.com/docs/mcp";
const huntr = "https://huntr.co/pricing";
const tailor = "https://huntr.co/product/resume-tailor";
const updates = "https://huntr.co/product-updates";
const teal = "https://tealhq.com/pricing";
const tracker = "https://tealhq.com/tools/job-tracker";
const extension = "https://tealhq.com/tool/job-search-chrome-extension";
const master = "https://help.tealhq.com/en/articles/14435726";
const paid = fact(
  pricing,
  "Pro costs $24 per month for 100 tracked jobs, 10 uploaded resumes, 10 builder resumes and 500 AI credits per paid period.",
);
const free = fact(
  pricing,
  "Track 25 jobs, upload 1 resume, build 2 resumes and create 1 cover letter. The 30 one-time AI credits cover about 4 tailoring runs at 7 credits each.",
);
const review = fact(
  "https://cursopus.com/features/resume-tailoring",
  "Compare each suggestion with your current text and the resume lines that support it. Choose which edits to keep.",
);
const board = fact(
  "https://cursopus.com/features/applications",
  "Drag cards across a Kanban board. Add and rename stages to match your search.",
);
const chrome = fact(
  "https://cursopus.com/features/applications",
  "Save jobs and autofill applications from a builder resume. Reading an uploaded PDF for autofill uses 7 AI credits.",
);
const builder = fact(
  "https://cursopus.com/features/resume-builder",
  "Export PDF and DOCX files from the resume builder.",
);
const letters = fact(
  pricing,
  "Create 1 AI cover letter on Free or 10 in total on Pro.",
);
const connector = fact(docs, "Connect Claude via MCP on Pro.");
function row(
  topic: string,
  cursopus: SourcedFact,
  ...competitor: SourcedFact[]
): ComparisonRow {
  return { topic, cursopus, competitor };
}
const importAnswer =
  "Not yet. Add jobs by URL, with the Chrome extension, or by pasting the description.";

export const COMPETITORS = [
  {
    slug: "huntr-alternative",
    name: "Huntr",
    officialUrl: "https://huntr.co",
    heading:
      "A Huntr alternative for tailoring each resume edit with its evidence",
    metaTitle: "Huntr alternative: Cursopus vs Huntr on price and tailoring",
    metaDescription:
      "Cursopus vs Huntr on price, resume tailoring, tracking and AI assistants. Where Huntr is stronger, where Cursopus fits, with dated sources.",
    intro:
      "Both trackers let you move cards across a board and choose individual resume edits. The difference shows up when you check a suggestion. Huntr displays a note and a live match score. Cursopus shows the lines from your resume that support the edit.",
    rows: [
      row(
        "Paid plan",
        paid,
        fact(
          huntr,
          "Pro costs $40 per month, $90 every 3 months ($30/month) or $160 every 6 months (about $26.66/month).",
        ),
      ),
      row(
        "Free plan",
        free,
        fact(
          huntr,
          "Track up to 100 jobs, keep unlimited base resumes and make 2 tailored resumes. Some AI credits are included.",
        ),
      ),
      row(
        "Tailoring review",
        review,
        fact(
          tailor,
          "Toggle each AI Tailor change or apply them all. Each change has a short note, and the Job Match Score updates live.",
        ),
      ),
      row(
        "Saved versions",
        fact(
          "https://cursopus.com/features/resume-tailoring",
          "Save a separate copy linked to the job. The original stays intact.",
        ),
        fact(tailor, "Keep tailored versions for each role."),
      ),
      row(
        "Tracker",
        board,
        fact(
          "https://help.huntr.co/en/articles/13413245-the-job-board",
          "Use several Kanban boards. Add, rename and reorder lists on each board.",
        ),
      ),
      row(
        "Chrome extension",
        chrome,
        fact(
          "https://huntr.co/product/job-tracker",
          "Save jobs with the Chrome Job Clipper and fill application forms with one click.",
        ),
        fact(huntr, "Autofill is included on every plan."),
      ),
      row(
        "Export",
        builder,
        fact(huntr, "Download PDFs for free."),
        fact(updates, "DOCX export is available too."),
      ),
      row(
        "Cover letters",
        letters,
        fact(
          huntr,
          "Unlimited AI cover letters are listed on Pro. Free includes a small number of AI credits.",
        ),
      ),
      row(
        "AI assistant connector",
        connector,
        fact(
          "https://docs.huntr.co",
          "MCP is not listed in the API documentation. Organizations can use a REST API and webhooks.",
        ),
        fact(updates, "MCP is not listed on the product updates page."),
      ),
    ],
    theyAreBetter: [
      fact(
        huntr,
        "The free plan leaves room for a long search with 100 jobs, unlimited base resumes and free PDF export.",
      ),
      fact(
        huntr,
        "Unlimited autofill is included even if you stay on the free plan.",
      ),
      fact(
        tailor,
        "A real-time match score and a short note sit beside each change you review.",
      ),
      fact(
        huntr,
        "Contacts and a map view help you track who you spoke to and where roles are located.",
      ),
      fact(
        "https://docs.huntr.co",
        "Organizations, such as schools, can follow their members' job searches through the Huntr API.",
      ),
    ],
    pickThemIf: [
      "You expect to keep dozens of applications open for months without paying for a subscription.",
      "You fill out similar forms every day and want autofill from the start.",
      "Your school or organization already uses Huntr.",
    ],
    pickCursopusIf: [
      "You pay month to month and want a lower monthly rate.",
      "You want to check whether a suggested achievement is backed by something you actually wrote.",
      "You want to save a posting and tailor a resume from the same Claude conversation on Pro.",
    ],
    faq: [
      {
        question: "Is Cursopus cheaper than Huntr?",
        answer: `Yes, month to month. Cursopus Pro costs $24 and Huntr Pro costs $40. Huntr also charges $90 for 3 months or $160 for 6 months, about $26.66 per month on the longer term. Prices checked ${CHECKED_ON}.`,
      },
      {
        question: "Can I try tailoring for free?",
        answer:
          "Yes. Cursopus gives you 30 credits once per account. A tailoring run uses 7, so you can try about 4 runs if you spend those credits on tailoring. Huntr includes 2 tailored resumes for free.",
      },
      {
        question: "How can I check a suggested edit?",
        answer:
          "Look at your current wording and the resume lines shown alongside the suggestion. Check that the new wording preserves your role, the scope of the work and any figures before saving.",
      },
      { question: "Can I import my Huntr data?", answer: importAnswer },
      {
        question: "Does Cursopus work with Claude?",
        answer:
          "Yes. On Pro, the MCP connector lets Claude save a job, propose edits and save your selection as a new resume.",
      },
    ],
  },
  {
    slug: "teal-alternative",
    name: "Teal",
    officialUrl: "https://tealhq.com",
    heading:
      "A Teal alternative with a Kanban board and source lines for each resume edit",
    metaTitle: "Teal alternative: Cursopus vs Teal for job tracking",
    metaDescription:
      "Cursopus vs Teal on tracking, resume tailoring and pricing. Where Teal is stronger, where Cursopus fits, with dated sources.",
    intro:
      "Teal groups applications in a table and helps you choose bullets from a master resume. Cursopus puts each job on a card you can move between stages. When you tailor a resume, you can check each proposed edit against the lines it came from.",
    rows: [
      row(
        "Paid plan",
        paid,
        fact(
          teal,
          "Teal+ costs $29 per 30 days, $13 per 7 days or $79 per 90 days.",
        ),
      ),
      row(
        "Free plan",
        free,
        fact(
          teal,
          "Track unlimited jobs and keep unlimited resumes. AI credits cover 5 bullets, 2 summaries and 2 cover letters.",
        ),
      ),
      row(
        "Tracker",
        board,
        fact(
          tracker,
          "A spreadsheet-style table tracks each job by stage, from Bookmarked to Negotiating.",
        ),
      ),
      row(
        "Tailoring review",
        review,
        fact(
          master,
          "Check the keyword Match Score and switch bullets in your master resume on or off.",
        ),
        fact(
          "https://help.tealhq.com/en/articles/9592114",
          "Use the AI Bullets and AI Professional Summary tools. Free accounts include 5 bullet and 2 summary generations.",
        ),
      ),
      row(
        "Export",
        builder,
        fact(
          "https://tealhq.com/tools/resume-builder",
          "Unlimited free PDF downloads. Word export is not listed on the resume builder page.",
        ),
      ),
      row(
        "Chrome extension",
        chrome,
        fact(
          extension,
          "Save jobs from 40+ boards, search across boards with Super Search and collect contacts. Autofill is not listed on the extension page.",
        ),
      ),
      row(
        "Cover letters",
        letters,
        fact(
          teal,
          "Use 2 free cover letter credits or generate unlimited letters on Teal+.",
        ),
      ),
    ],
    theyAreBetter: [
      fact(
        teal,
        "You can keep tracking new leads and building resumes for free without counting them.",
      ),
      fact(
        teal,
        "The $13 weekly option suits a short burst of applications when you already have a shortlist.",
      ),
      fact(
        master,
        "Keyword colors help you spot relevant experience in your master resume that you left out of the current version.",
      ),
      fact(
        tracker,
        "Contacts, 40+ email templates and scheduled follow-ups help you keep networking alongside applications.",
      ),
      fact(
        extension,
        "Super Search opens matching listings across several job boards from the extension.",
      ),
    ],
    pickThemIf: [
      "You save lots of possibilities before deciding which roles to pursue and want unlimited free tracking.",
      "You maintain a master resume and like matching keywords before choosing bullets for each application.",
      "Much of your search involves introductions, outreach and following up with people.",
    ],
    pickCursopusIf: [
      "You want to drag a card into a stage you named yourself, such as Take-home exercise.",
      "You want suggestions across the resume and a way to check the source lines behind each one.",
      "You need a DOCX file from the builder or want to work in Claude through the Pro connector.",
    ],
    faq: [
      {
        question: "Does Cursopus offer a weekly plan?",
        answer:
          "No. Cursopus Pro costs $24 per month. Teal+ costs $13 for 7 days, $29 for 30 days or $79 for 90 days.",
      },
      {
        question: "How many jobs can I track for free?",
        answer:
          "Cursopus Free tracks up to 25 jobs. Teal has unlimited free tracking.",
      },
      {
        question: "Does Cursopus check how well my resume matches a job?",
        answer:
          "Yes. A new match check costs 5 credits. Teal puts keyword matching at the center of its master resume workflow.",
      },
      {
        question: "Can I customize stages in Cursopus?",
        answer:
          "Yes. Add and rename stages on the board, then drag your applications between them as each conversation progresses.",
      },
      {
        question: "Does tailoring change my original resume?",
        answer:
          "No. Cursopus saves the edits you choose in a separate copy linked to the job, so you can reuse your original for another role.",
      },
      { question: "Can I import my Teal data?", answer: importAnswer },
    ],
  },
] satisfies readonly Competitor[];
