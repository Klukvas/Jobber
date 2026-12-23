import { expect, it } from "vitest";
import { PRO_PRICE_USD } from "@/shared/lib/analytics";
import { AI_ACTION_COSTS, PUBLIC_PLANS } from "../publicPlans";

it("publishes the approved allowances and affordable tailoring estimates", () => {
  expect(PUBLIC_PLANS).toEqual({
    free: {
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
    },
    pro: {
      priceUsd: 24,
      jobs: 100,
      board: true,
      resumes: 10,
      builders: 10,
      letters: 10,
      credits: 500,
      creditPeriod: "confirmedPaidBillingPeriod",
      approxTailoringRuns: 70,
      assistant: true,
    },
  });
  expect(PUBLIC_PLANS.pro.priceUsd).toBe(PRO_PRICE_USD);
  expect(AI_ACTION_COSTS).toEqual({
    tailoring: 7,
    coverLetter: 5,
    match: 5,
    interviewPlan: 8,
    practiceFeedback: 3,
    jobParsing: 2,
  });
  for (const plan of Object.values(PUBLIC_PLANS)) {
    expect(plan.approxTailoringRuns * AI_ACTION_COSTS.tailoring).toBeLessThanOrEqual(plan.credits);
    expect(Object.isFrozen(plan)).toBe(true);
  }
  expect(Object.isFrozen(PUBLIC_PLANS)).toBe(true);
  expect(Object.isFrozen(AI_ACTION_COSTS)).toBe(true);
});
