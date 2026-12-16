import { isTopmostOverlay } from "@/shared/hooks/useTopmostEscape";
import { aiConsentStore } from "@/shared/lib/aiCredits";
import { onboardingStore } from "@/features/tailor-onboarding/useTailorOnboarding";
import { StrictMode, useState } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/services/api";
import type { JobDTO } from "@/shared/types/api";
import type { ResumeBuilderDTO } from "@/shared/types/resume-builder";
import type { TailoringProposal } from "@/services/resumeTailoringService";
import { ResumeTailoringModal } from "./ResumeTailoringModal";
import { JobResumeTailoringCard } from "./JobResumeTailoringCard";
const features = vi.hoisted(() => ({ PAYMENTS: false }));
const subscription = vi.hoisted(() => ({ plan: "free" }));
vi.mock("@/shared/lib/features", async (original) => ({
  ...await original<typeof import("@/shared/lib/features")>(), FEATURES: features,
}));
vi.mock("@/shared/hooks/useSubscription", () => ({ useSubscription: () => ({ subscription, plan: subscription.plan }) }));
vi.mock("@/features/subscription/useCheckout", () => ({ useCheckout: () => ({ isReady: true }) }));
const mocks = vi.hoisted(() => ({ unavailable: false, generate: vi.fn(), apply: vi.fn(), prepare: vi.fn(), success: vi.fn(), sourceReview: vi.fn(), importUploaded: vi.fn() }));
vi.mock("@/services/resumeTailoringService", () => ({ resumeTailoringService: { generate: mocks.generate, apply: mocks.apply, sourceReview: mocks.sourceReview, importUploaded: mocks.importUploaded } }));
vi.mock("@/features/resume-builder/lib/resumeDocumentSync", () => ({ ensureStoredResumeDocument: mocks.prepare }));
vi.mock("@/shared/lib/notifications", () => ({ showSuccessNotification: mocks.success }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }) }));
const job: JobDTO = { id: "job-1", title: "Engineer", description: "Build React interfaces", is_archived: false, is_favorite: false, last_activity_at: "2026-01-01", created_at: "2026-01-01", updated_at: "2026-01-02" };
const source = { id: "source-1", title: "My Builder Resume", updated_at: "2026-01-01" } as ResumeBuilderDTO;
const otherSource = { ...source, id: "source-2", title: "Second Builder Resume" };
const proposal: TailoringProposal = {
  proposal_id: "proposal-1", expires_at: "2099-01-01T00:00:00Z", job: { id: job.id, title: job.title }, source_resume: { id: source.id, title: source.title },
  changes: [
    { id: "summary", kind: "summary", before: "I build interfaces", after: "React interface engineer", reason: "Emphasizes the relevant work", evidence: [{ section: "summary", quote: "I build interfaces" }] },
    { id: "experience", kind: "experience", experience_id: "experience-1", company: "Acme", position: "Engineer", before: "Created interfaces", after: "Created React interfaces", reason: "Matches the Job", evidence: [] },
    { id: "skills", kind: "skill_order", before: [{ id: "a", name: "SQL" }, { id: "b", name: "React" }], after: [{ id: "b", name: "React" }, { id: "a", name: "SQL" }], reason: "Relevant skill first", evidence: [] },
  ],
};
function Location() { return <p data-testid="location">{useLocation().pathname}</p>; }
function Harness({ resumes = [source, otherSource] }: { resumes?: ResumeBuilderDTO[] }) {
  const [open, setOpen] = useState(true);
  return <>{open && <ResumeTailoringModal job={job} builderResumes={resumes} isLoading={false} isError={false} onClose={() => setOpen(false)} />}<Location /></>;
}
function setup(children = <Harness />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const view = render(<QueryClientProvider client={client}><MemoryRouter>{children}</MemoryRouter></QueryClientProvider>);
  return { ...view, client, user: userEvent.setup() };
}
function deferred<T>() { let resolve: (value: T) => void = () => {}; const promise = new Promise<T>((done) => { resolve = done; }); return { promise, resolve }; }
async function generate(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() => expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
  await screen.findByText("jobs.tailoring.review");
}
describe("Job resume tailoring", () => {
  afterEach(() => { features.PAYMENTS = false; vi.unstubAllGlobals(); });
  beforeEach(() => { mocks.unavailable = false; sessionStorage.clear(); vi.clearAllMocks(); mocks.sourceReview.mockResolvedValue({import_id:"",requires_review:false}); mocks.prepare.mockResolvedValue(undefined); mocks.generate.mockResolvedValue(proposal); mocks.apply.mockResolvedValue({ resume_builder: { id: "copy-1", title: "Copy" }, job_id: job.id }); });
  function autostart(available = true) {
    const store = onboardingStore("strict-user");
    store.selectResume(source.id);
    store.createdJob(job.id);
    store.handOff();
    const ready = vi.fn(store.markDone);
    const client = new QueryClient({defaultOptions: {queries: {retry: false}}});
    mocks.unavailable = !available;
    client.setQueryData(["tailoring-recognition", job.id, source.id], {requires_review: false});
    const tree = (revision: string) => <StrictMode><QueryClientProvider client={client}><MemoryRouter>
      <ResumeTailoringModal key={revision} job={job} builderResumes={[source]} isLoading={false} isError={false}
        autoGenerate={id => store.claim(job.id, id)} onReviewReady={ready} onClose={() => {}} />
    </MemoryRouter></QueryClientProvider></StrictMode>;
    const view = render(tree("first"));
    return { store, ready, remount: () => view.rerender(tree("updated")) };
  }
  it("generates once under StrictMode, shows review, and preserves the latch across revision remounts", async () => {
    const {store, ready, remount} = autostart();
    await screen.findByText("jobs.tailoring.review");
    expect(ready).toHaveBeenCalledOnce();
    expect(store.read().status).toBe("done");
    remount();
    await waitFor(() => expect(mocks.sourceReview.mock.calls.length).toBeGreaterThan(1));
    expect(mocks.generate).toHaveBeenCalledTimes(1);
  });
  it("dispatches exactly one tailoring POST after credit consent under StrictMode", async () => {
    const savedJob = { ...job, id: crypto.randomUUID() };
    const builder = { ...source, id: crypto.randomUUID() };
    const store = onboardingStore("http-user");
    store.selectResume(builder.id);
    store.createdJob(savedJob.id);
    store.handOff();
    const real = await vi.importActual<typeof import("@/services/resumeTailoringService")>("@/services/resumeTailoringService");
    mocks.generate.mockImplementationOnce(real.resumeTailoringService.generate);
    const requests: Request[] = [];
    vi.stubGlobal("fetch", async (request: Request) => {
      requests.push(request);
      return Response.json({
        proposal_id: crypto.randomUUID(), expires_at: proposal.expires_at,
        job: savedJob, source_resume: builder, changes: [proposal.changes[0]],
      });
    });
    try {
      const client = new QueryClient();
      client.setQueryData(["tailoring-recognition", savedJob.id, builder.id], {requires_review: false});
      render(<StrictMode><QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[`/app/jobs/${savedJob.id}?tailoringSource=${builder.id}`]}>
          <JobResumeTailoringCard job={savedJob} builderResumes={[builder]} isLoading={false} isError={false}
            isJobDirty={false} isJobSaving={false} autoGenerate={id => store.claim(savedJob.id, id)} onReviewReady={store.markDone} />
        </MemoryRouter>
      </QueryClientProvider></StrictMode>);
      await waitFor(() => expect(aiConsentStore.getSnapshot()?.operation).toBe("tailor"));
      expect(requests).toHaveLength(0);
      await act(async () => aiConsentStore.getSnapshot()?.finish(true));
      await screen.findByText("jobs.tailoring.review");
      expect(requests).toHaveLength(1);
      expect(requests[0].method).toBe("POST");
      expect(new URL(requests[0].url).pathname).toBe(`/api/v1/jobs/${savedJob.id}/resume-tailoring`);
      expect(store.read().status).toBe("done");
    } finally {
      aiConsentStore.getSnapshot()?.finish(false);
      vi.unstubAllGlobals();
    }
  });
  it("reserves retries for the Generate button after cancelled consent and a remount", async () => {
    mocks.generate.mockRejectedValueOnce(new DOMException("cancelled", "AbortError"));
    const {store, remount} = autostart();
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledOnce());
    expect(store.read()).toMatchObject({status: "handedOff", autostartUsed: true});
    remount();
    const button = screen.getByRole("button", {name:"jobs.tailoring.generate"});
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    await screen.findByText("jobs.tailoring.review");
    expect(mocks.generate).toHaveBeenCalledTimes(2);
  });
  it("leaves the latch available when AI is unavailable", async () => {
    const {store} = autostart(false);
    await screen.findByText("ai.unavailable");
    expect(store.read().autostartUsed).toBeUndefined();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("waits for successful recognition and does not start a source needing review", async () => {
    mocks.sourceReview.mockResolvedValue({requires_review: true});
    const claim = vi.fn(() => true);
    setup(<ResumeTailoringModal job={job} builderResumes={[source]} isLoading={false} isError={false} onClose={() => {}} autoGenerate={claim} />);
    await screen.findByText("jobs.tailoring.pdf.reviewHint");
    expect(claim).not.toHaveBeenCalled();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("requires explicit keyboard selection and applies only the accepted change before opening the new editor", async () => {
    const { user, client } = setup();
    const invalidation = vi.spyOn(client, "invalidateQueries");
    await generate(user);
    expect(screen.getByText("React interface engineer")).toBeInTheDocument();
    expect(screen.getByText("Emphasizes the relevant work")).toBeInTheDocument();
    expect(screen.getByText("SQL → React")).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox").every((checkbox) => !(checkbox as HTMLInputElement).checked)).toBe(true);
    const save = screen.getByRole("button", { name: "jobs.tailoring.saveCopy" });
    expect(save).toBeDisabled();
    const summary = screen.getByRole("checkbox", { name: "jobs.tailoring.summary" });
    summary.focus();
    await user.keyboard(" ");
    expect(save).toBeEnabled();
    await user.clear(screen.getByLabelText("jobs.tailoring.copyTitle"));
    await user.type(screen.getByLabelText("jobs.tailoring.copyTitle"), "  New copy  ");
    await user.click(save);
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/app/resume-builder/copy-1"));
    expect(mocks.apply).toHaveBeenCalledExactlyOnceWith(job.id, proposal.proposal_id, ["summary"], "New copy");
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ["resume-builders"] });
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ["job", job.id] });
    expect(mocks.success).toHaveBeenCalledWith("jobs.tailoring.saved");
  });
  it("cancels generation on close and ignores a late successful response", async () => {
    const pending = deferred<TailoringProposal>(); mocks.generate.mockReturnValue(pending.promise);
    const { user } = setup();
    await waitFor(() => expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledOnce());
    const options = mocks.generate.mock.calls[0][3] as { signal: AbortSignal };
    await user.click(screen.getByRole("button", { name: "common.cancel" }));
    expect(options.signal.aborted).toBe(true);
    await act(async () => pending.resolve(proposal));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mocks.apply).not.toHaveBeenCalled();
  });
  it("drops an old source response and starts a clean review for a new source", async () => {
    const pending = deferred<TailoringProposal>(); mocks.generate.mockReturnValueOnce(pending.promise);
    const { user } = setup();
    await waitFor(() => expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledOnce());
    await user.selectOptions(screen.getByLabelText("jobs.tailoring.source"), otherSource.id);
    await act(async () => pending.resolve(proposal));
    expect(screen.queryByText("jobs.tailoring.review")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeEnabled();
  });
  it("does not request AI when the modal closes while source saving is pending", async () => {
    const pending = deferred<void>(); mocks.prepare.mockReturnValueOnce(pending.promise);
    const { user } = setup();
    await waitFor(() => expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
    await user.click(screen.getByRole("button", { name: "common.cancel" }));
    await act(async () => pending.resolve());
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("drops late generation results when the saved Job revision changes", async () => {
    const pending = deferred<TailoringProposal>(); mocks.generate.mockReturnValueOnce(pending.promise);
    function RevisionHarness() {
      const [revision, setRevision] = useState(job.updated_at);
      return <><button onClick={() => setRevision("new-revision")}>Change saved Job</button><JobResumeTailoringCard job={{ ...job, updated_at: revision }} builderResumes={[source]} isLoading={false} isError={false} isJobDirty={false} isJobSaving={false} /></>;
    }
    const { user } = setup(<RevisionHarness />);
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.title" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeEnabled());
  await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledOnce());
    await user.click(screen.getByRole("button", { name: "Change saved Job" }));
    await act(async () => pending.resolve(proposal));
    expect(screen.queryByText("jobs.tailoring.review")).not.toBeInTheDocument();
  });
  it("recovers a previously saved copy even when the proposal has expired", async () => {
    mocks.generate.mockResolvedValueOnce({ ...proposal, expires_at: "2000-01-01T00:00:00Z" });
    const { user } = setup(); await generate(user);
    await user.click(screen.getByRole("checkbox", { name: "jobs.tailoring.summary" }));
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.saveCopy" }));
    await waitFor(() => expect(mocks.apply).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/app/resume-builder/copy-1"));
  });
  it.each(["CREDIT_UNAVAILABLE", "PLAN_LIMIT_REACHED"])("keeps tailoring open when dismissing pricing after %s", async (code) => {
    features.PAYMENTS = true;
    const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    const onClose = vi.fn();
    const onBlockedClose = vi.fn();
    mocks.generate.mockRejectedValueOnce(new ApiError("quota", code, 403));
    const { user } = setup(<ResumeTailoringModal job={job} builderResumes={[source]} isLoading={false} isError={false} onClose={onClose} onBlockedClose={onBlockedClose} />);
    const tailoring = screen.getByRole("dialog");
    await waitFor(() => expect(screen.getByText("jobs.tailoring.generate")).toBeEnabled());
    await user.click(screen.getByText("jobs.tailoring.generate"));
    const upgrade = await screen.findByRole("button", { name: "paywall.cta.seePro" });
    await user.click(upgrade);
    expect(isTopmostOverlay(tailoring)).toBe(false);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBe(tailoring);
    await user.click(upgrade);
    const pricing = screen.getByRole("dialog", { name: "settings.subscription.pricing.modalTitle" });
    await user.click(pricing.parentElement!);
    expect(screen.getByRole("dialog")).toBe(tailoring);
    expect(onClose).not.toHaveBeenCalled();
    expect(onBlockedClose).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledWith(expect.stringContaining("/events/paywall"), expect.objectContaining({ body: JSON.stringify({ resource: "tailoring" }) }));
  });

  it("keeps selections after quota errors and prevents duplicate saves", async () => {
    mocks.apply.mockRejectedValueOnce(new ApiError("internal provider detail", "PLAN_LIMIT_REACHED", 403));
    const { user } = setup(); await generate(user);
    await user.click(screen.getByRole("checkbox", { name: "jobs.tailoring.selectAll" }));
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.saveCopy" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("jobs.tailoring.errors.limitReached");
    expect(screen.getByRole("checkbox", { name: "jobs.tailoring.summary" })).toBeChecked();
    expect(screen.queryByText("internal provider detail")).not.toBeInTheDocument();
    const pending = deferred<{ resume_builder: { id: string }; job_id: string }>(); mocks.apply.mockReturnValue(pending.promise);
    await user.dblClick(screen.getByRole("button", { name: "jobs.tailoring.saveCopy" }));
    expect(mocks.apply).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "common.cancel" })).toBeDisabled();
    expect(screen.getByLabelText("jobs.tailoring.source")).toBeDisabled();
    await act(async () => pending.resolve({ resume_builder: { id: "copy-1" }, job_id: job.id }));
  });
  it("does not navigate to an old copy after switching Jobs during save", async () => {
    const pending = deferred<{ resume_builder: { id: string }; job_id: string }>();
    mocks.apply.mockReturnValueOnce(pending.promise);
    function JobSwitchHarness() {
      const [jobId, setJobId] = useState(job.id);
      return <><button onClick={() => setJobId("job-2")}>Switch Job</button><JobResumeTailoringCard key={jobId} job={{ ...job, id: jobId }} builderResumes={[source]} isLoading={false} isError={false} isJobDirty={false} isJobSaving={false} /><Location /></>;
    }
    const { user, client } = setup(<JobSwitchHarness />);
    const invalidation = vi.spyOn(client, "invalidateQueries");
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.title" }));
    await generate(user);
    await user.click(screen.getByRole("checkbox", { name: "jobs.tailoring.summary" }));
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.saveCopy" }));
    expect(screen.getByRole("button", { name: "common.cancel" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "common.close" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Switch Job" }));
    await act(async () => pending.resolve({ resume_builder: { id: "old-copy" }, job_id: job.id }));
    expect(screen.getByTestId("location")).toHaveTextContent("/");
    expect(screen.getByTestId("location")).not.toHaveTextContent("old-copy");
    expect(mocks.success).not.toHaveBeenCalled();
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ["job", job.id] });
  });
  it("requires regeneration after a server stale response", async () => {
    mocks.apply.mockRejectedValueOnce(new ApiError("", "SOURCE_CHANGED", 409));
    const { user } = setup(); await generate(user);
    await user.click(screen.getByRole("checkbox", { name: "jobs.tailoring.summary" }));
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.saveCopy" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("jobs.tailoring.errors.stale");
    expect(screen.queryByRole("button", { name: "jobs.tailoring.saveCopy" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "jobs.tailoring.regenerate" })).toBeEnabled();
  });
  it("shows AI unavailable without producing a fake review", async () => {
    mocks.generate.mockRejectedValueOnce(new ApiError("", "AI_UNAVAILABLE", 503));
    const { user } = setup(); await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("jobs.tailoring.errors.unavailable");
    expect(screen.queryByText("jobs.tailoring.review")).not.toBeInTheDocument();
    expect(mocks.apply).not.toHaveBeenCalled();
  });
  it("blocks an unsaved source before requesting AI and offers its editor", async () => {
    mocks.prepare.mockRejectedValueOnce(new Error("unsaved"));
    const { user } = setup(); await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("jobs.tailoring.errors.sourceUnsaved");
    expect(screen.getByRole("link", { name: "jobs.tailoring.openSource" })).toHaveAttribute("href", "/app/resume-builder/source-1");
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("never offers save for an empty change set", async () => {
    mocks.generate.mockResolvedValueOnce({ ...proposal, changes: [] });
    const { user } = setup(); await generate(user);
    expect(screen.getByText("jobs.tailoring.noChanges")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "jobs.tailoring.saveCopy" })).not.toBeInTheDocument();
  });
  it("localizes AI_NO_CHANGES and starts a distinct operation only on an explicit new attempt", async () => {
    mocks.generate.mockRejectedValueOnce(new ApiError("unsupported backend text", "AI_NO_CHANGES", 422));
    const { user, client } = setup();
    const invalidation = vi.spyOn(client, "invalidateQueries");
    await waitFor(() => expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeEnabled());
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.generate" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("common.aiErrors.noChanges");
    expect(screen.queryByText("unsupported backend text")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "jobs.tailoring.saveCopy" })).not.toBeInTheDocument();
    expect(mocks.generate).toHaveBeenCalledOnce();
    expect(invalidation).toHaveBeenCalledWith({ queryKey: ["subscription"] });
    await user.click(screen.getByRole("button", { name: "jobs.tailoring.newAttempt" }));
    await screen.findByText("jobs.tailoring.review");
    expect(mocks.generate).toHaveBeenCalledTimes(2);
    expect(mocks.generate.mock.calls[1][3].requestKey).not.toBe(mocks.generate.mock.calls[0][3].requestKey);
  });
  it("guides users without Builder Resumes to the existing Resumes page", () => {
    setup(<Harness resumes={[]} />);
    expect(screen.getByText("jobs.tailoring.empty")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "jobs.tailoring.createResume" })).toHaveAttribute("href", "/app/resumes");
    expect(screen.getByRole("button", { name: "jobs.tailoring.generate" })).toBeDisabled();
  });
  it.each([{ isJobDirty: true, description: job.description, message: "saveJobFirst" }, { isJobDirty: false, description: " ", message: "missingDescription" }])("blocks unsaved Jobs and missing descriptions", ({ isJobDirty, description, message }) => {
    setup(<JobResumeTailoringCard job={{ ...job, description }} builderResumes={[source]} isLoading={false} isError={false} isJobDirty={isJobDirty} isJobSaving={false} />);
    expect(screen.getByText(`jobs.tailoring.${message}`)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "jobs.tailoring.title" })).toBeDisabled();
  });
  it("requires recognition review before enabling generation and keeps the Job in the editor link", async () => {
    mocks.sourceReview.mockResolvedValue({import_id:"import-1",requires_review:true});
    setup();
    expect(await screen.findByRole("link", {name:"jobs.tailoring.pdf.reviewTitle"})).toHaveAttribute("href",`/app/resume-builder/${source.id}?tailoringJob=${job.id}&recognition=import-1`);
    expect(screen.getByRole("button",{name:"jobs.tailoring.generate"})).toBeDisabled();
    expect(mocks.generate).not.toHaveBeenCalled();
  });
  it("retains the generation request identity across a lost response and reopening", async () => {
    mocks.generate.mockRejectedValueOnce(new ApiError("","NETWORK_ERROR",0));
    const first=setup();
    await waitFor(()=>expect(screen.getByRole("button",{name:"jobs.tailoring.generate"})).toBeEnabled());
    await first.user.click(screen.getByRole("button",{name:"jobs.tailoring.generate"}));
    await screen.findByRole("alert");
    const key=mocks.generate.mock.calls[0][3].requestKey;
    first.unmount();
    const second=setup();await generate(second.user);
    expect(mocks.generate.mock.calls[1][3].requestKey).toBe(key);
  });
  it.each([{ code: "AI_TIMEOUT", status: 422 }, { code: "AI_INVALID_RESPONSE", status: 422 }, { code: "AI_REQUEST_FAILED", status: 422 }])("offers an explicit fresh AI attempt after $code", async ({ code, status }) => {
    mocks.generate.mockRejectedValueOnce(new ApiError("",code,status));
    const {user}=setup();
    await waitFor(()=>expect(screen.getByRole("button",{name:"jobs.tailoring.generate"})).toBeEnabled());
    await user.click(screen.getByRole("button",{name:"jobs.tailoring.generate"}));
    await user.click(await screen.findByRole("button",{name:"jobs.tailoring.newAttempt"}));
    await screen.findByText("jobs.tailoring.review");
    expect(mocks.generate.mock.calls[1][3].requestKey).not.toBe(mocks.generate.mock.calls[0][3].requestKey);
  });
  it("shows PDF disclosure and never navigates after cancelling an in-flight import", async () => {
    const pending=deferred<{resume_builder:{id:string};import_id:string;job_id:string}>();mocks.importUploaded.mockReturnValue(pending.promise);
    function PDFHarness(){const [open,setOpen]=useState(true);return <>{open&&<ResumeTailoringModal job={job} builderResumes={[source]} uploadedResumes={[{id:"pdf-1",title:"Original PDF"} as import("@/shared/types/api").ResumeDTO]} isLoading={false} isError={false} onClose={()=>setOpen(false)} />}<Location/></>;}
    const {user}=setup(<PDFHarness/>);
    await user.selectOptions(screen.getByLabelText("jobs.tailoring.source"),"pdf:pdf-1");
    expect(screen.getByText("jobs.tailoring.pdf.disclosure")).toBeInTheDocument();expect(screen.getByText("jobs.tailoring.pdf.usage")).toBeInTheDocument();
    await user.click(screen.getByRole("button",{name:"jobs.tailoring.pdf.importReview"}));
    await waitFor(()=>expect(mocks.importUploaded).toHaveBeenCalledOnce());
    await user.click(screen.getByRole("button",{name:"common.cancel"}));
    await act(async()=>pending.resolve({resume_builder:{id:"recognized"},import_id:"import-1",job_id:job.id}));
    expect(screen.getByTestId("location")).toHaveTextContent("/");expect(screen.queryByRole("dialog")).not.toBeInTheDocument();expect(mocks.apply).not.toHaveBeenCalled();
  });
  it("keeps the returned corrected source while the resume list is loading", async () => {
    function SlowReturn(){const [loaded,setLoaded]=useState(false);return <><button onClick={()=>setLoaded(true)}>Load resumes</button><ResumeTailoringModal job={job} builderResumes={loaded?[source,otherSource]:[]} isLoading={!loaded} isError={false} onClose={()=>{}} /></>;}
    const client=new QueryClient({defaultOptions:{queries:{retry:false}}});const user=userEvent.setup();
    render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[`/?tailoringSource=${otherSource.id}`]}><SlowReturn/></MemoryRouter></QueryClientProvider>);
    await user.click(screen.getByRole("button",{name:"Load resumes"}));expect(screen.getByLabelText("jobs.tailoring.source")).toHaveValue(otherSource.id);
  });

  it("recovers the same PDF import request after a network loss and reopening", async () => {
    const pdf={id:"pdf-1",title:"Original"} as import("@/shared/types/api").ResumeDTO;
    const view=()=> <><ResumeTailoringModal job={job} builderResumes={[source]} uploadedResumes={[pdf]} isLoading={false} isError={false} onClose={()=>{}}/><Location/></>;
    mocks.importUploaded.mockRejectedValueOnce(new ApiError("","NETWORK_ERROR",0));
    const first=setup(view());await first.user.selectOptions(screen.getByLabelText("jobs.tailoring.source"),"pdf:pdf-1");await first.user.click(screen.getByRole("button",{name:"jobs.tailoring.pdf.importReview"}));await screen.findByRole("alert");const key=mocks.importUploaded.mock.calls[0][2];first.unmount();
    mocks.importUploaded.mockResolvedValue({resume_builder:{id:"recovered-copy"},import_id:"import",job_id:job.id});
    const second=setup(view());await second.user.selectOptions(screen.getByLabelText("jobs.tailoring.source"),"pdf:pdf-1");await second.user.click(screen.getByRole("button",{name:"jobs.tailoring.pdf.importReview"}));await waitFor(()=>expect(mocks.importUploaded).toHaveBeenCalledTimes(2));expect(mocks.importUploaded.mock.calls[1][2]).toBe(key);
    await waitFor(()=>expect(screen.getByTestId("location")).toHaveTextContent("/app/resume-builder/recovered-copy"));
  });
  it("offers manual resume text after an unreadable PDF and uses a distinct request", async () => {
    mocks.importUploaded.mockRejectedValueOnce(new ApiError("","PDF_UNREADABLE",422));
    const {user}=setup(<><ResumeTailoringModal job={job} builderResumes={[]} uploadedResumes={[{id:"pdf-1",title:"Scanned PDF"} as import("@/shared/types/api").ResumeDTO]} isLoading={false} isError={false} onClose={()=>{}}/><Location/></>);
    await user.selectOptions(screen.getByLabelText("jobs.tailoring.source"),"pdf:pdf-1");await user.click(screen.getByRole("button",{name:"jobs.tailoring.pdf.importReview"}));expect(await screen.findByRole("alert")).toHaveTextContent("jobs.tailoring.errors.pdfUnreadable");
    const button=screen.getByRole("button",{name:"jobs.tailoring.pdf.importReview"});expect(button).toBeDisabled();await user.type(screen.getByLabelText("resumeBuilder.import.resumeText"),"My verified resume text");
    mocks.importUploaded.mockResolvedValue({resume_builder:{id:"manual-copy"},import_id:"manual",job_id:job.id});await user.click(button);await waitFor(()=>expect(mocks.importUploaded).toHaveBeenCalledTimes(2));expect(mocks.importUploaded.mock.calls[1][3]).toBe("My verified resume text");expect(mocks.importUploaded.mock.calls[1][2]).not.toBe(mocks.importUploaded.mock.calls[0][2]);
  });
  it("rotates the PDF request only on explicit new attempt after a terminal failure", async () => {
    mocks.importUploaded.mockRejectedValueOnce(new ApiError("","AI_TIMEOUT",504));
    const {user}=setup(<ResumeTailoringModal job={job} builderResumes={[]} uploadedResumes={[{id:"pdf-1",title:"PDF"} as import("@/shared/types/api").ResumeDTO]} isLoading={false} isError={false} onClose={()=>{}}/>);
    await user.selectOptions(screen.getByLabelText("jobs.tailoring.source"),"pdf:pdf-1");await user.click(screen.getByRole("button",{name:"jobs.tailoring.pdf.importReview"}));
    mocks.importUploaded.mockResolvedValue({resume_builder:{id:"fresh-copy"},import_id:"fresh",job_id:job.id});await user.click(await screen.findByRole("button",{name:"jobs.tailoring.newAttempt"}));await waitFor(()=>expect(mocks.importUploaded).toHaveBeenCalledTimes(2));expect(mocks.importUploaded.mock.calls[1][2]).not.toBe(mocks.importUploaded.mock.calls[0][2]);
  });

});

vi.mock("@/shared/hooks/useAIAvailability", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/shared/hooks/useAIAvailability")>(),
  useAIAvailability: () => ({ unavailable: mocks.unavailable, isChecking: false, markUnavailable: vi.fn() }),
}));
