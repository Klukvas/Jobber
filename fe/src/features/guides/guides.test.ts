import { CHECKED_ON } from "@/features/compare/competitors";
import { expect, it } from "vitest";
import { TOOLS } from "@/features/mcp/connector";
import { GUIDES } from "./guides";

it.each(GUIDES)("uses documented connector tools in $slug", (guide) => {
  const names = guide.steps.flatMap((step) => step.toolNames ?? []);
  expect(names).toEqual(
    expect.arrayContaining([
      "create_job",
      "tailor_resume",
      "apply_tailoring",
      "get_resume_pdf_link",
    ]),
  );
  for (const name of names)
    expect(TOOLS.map((tool) => tool.name)).toContain(name);
  expect(guide.checkedOn).toBe(CHECKED_ON);
});
