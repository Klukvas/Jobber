import { PRO_PRICE_USD } from "@/shared/lib/analytics";

export type PublicPlanId = "free" | "pro";

export type CreditPeriod =
  | "oncePerAccount"
  | "confirmedPaidBillingPeriod";

export interface PublicPlan {
  readonly priceUsd: number;
  readonly jobs: number;
  readonly board: boolean;
  readonly resumes: number;
  readonly builders: number;
  readonly letters: number;
  readonly credits: number;
  readonly creditPeriod: CreditPeriod;
  readonly approxTailoringRuns: number;
  readonly assistant: boolean;
}

export type AiAction =
  | "tailoring"
  | "coverLetter"
  | "match"
  | "interviewPlan"
  | "practiceFeedback"
  | "jobParsing";

export const AI_ACTION_COSTS = Object.freeze({
  tailoring: 7,
  coverLetter: 5,
  match: 5,
  interviewPlan: 8,
  practiceFeedback: 3,
  jobParsing: 2,
} as const satisfies Readonly<Record<AiAction, number>>);

export const PUBLIC_PLANS = Object.freeze({
  free: Object.freeze({
    priceUsd: 0,
    jobs: 25,
    board: true,
    resumes: 1,
    builders: 2,
    letters: 1,
    credits: 30,
    creditPeriod: "oncePerAccount",
    approxTailoringRuns: 4,
    assistant: false,
  } as const),
  pro: Object.freeze({
    priceUsd: PRO_PRICE_USD,
    jobs: 100,
    board: true,
    resumes: 10,
    builders: 10,
    letters: 10,
    credits: 500,
    creditPeriod: "confirmedPaidBillingPeriod",
    approxTailoringRuns: 70,
    assistant: true,
  } as const),
} as const satisfies Readonly<Record<PublicPlanId, PublicPlan>>);
