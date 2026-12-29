import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { resumeQueryKeys } from "@/shared/lib/resumeQueryKeys";
import type { ResumeDTO } from "@/shared/types/api";
import type { ResumeBuilderDTO } from "@/shared/types/resume-builder";
import { CreateResumeModal } from "../CreateResumeModal";
import { EditResumeModal } from "../EditResumeModal";
import { DeleteResumeModal } from "../DeleteResumeModal";
import { RenameBuilderResumeModal } from "../RenameBuilderResumeModal";

const mockCreate = vi.hoisted(() => vi.fn());
const mockUpdate = vi.hoisted(() => vi.fn());
const mockDelete = vi.hoisted(() => vi.fn());
const mockUploadResume = vi.hoisted(() => vi.fn());
const mockLooksLikePdf = vi.hoisted(() =>
  vi.fn((file: File) => Promise.resolve(Boolean(file))),
);
const mockBuilderUpdate = vi.hoisted(() => vi.fn());
const mockShowSuccess = vi.hoisted(() => vi.fn());
const mockShowError = vi.hoisted(() => vi.fn());

vi.mock("@/services/resumesService", () => ({
  resumesService: {
    create: mockCreate,
    update: mockUpdate,
    delete: mockDelete,
    uploadResume: mockUploadResume,
  },
  looksLikePdf: (file: File) => mockLooksLikePdf(file),
}));

vi.mock("@/services/resumeBuilderService", () => ({
  resumeBuilderService: {
    update: mockBuilderUpdate,
  },
}));

vi.mock("@/shared/lib/notifications", () => ({
  showSuccessNotification: mockShowSuccess,
  showErrorNotification: mockShowError,
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts?.name ? `${key}:${opts.name}` : key,
    i18n: { language: "en", changeLanguage: vi.fn() },
  }),
}));

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

function makeResume(overrides?: Partial<ResumeDTO>): ResumeDTO {
  return {
    id: "r-1",
    title: "My Resume",
    file_url: "https://example.com/r.pdf",
    storage_type: "external",
    is_active: true,
    can_delete: true,
    applications_count: 0,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeBuilder(): ResumeBuilderDTO {
  return {
    id: "b-1",
    title: "Built Resume",
    template_id: "professional",
    font_family: "Inter",
    primary_color: "#000",
    text_color: "#333",
    spacing: 150,
    margin_top: 40,
    margin_bottom: 40,
    margin_left: 40,
    margin_right: 40,
    layout_mode: "single",
    sidebar_width: 35,
    font_size: 12,
    skill_display: "",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("CreateResumeModal — URL mode", () => {
  it("keeps submit disabled until title and url are provided", async () => {
    const user = userEvent.setup();
    renderWithClient(<CreateResumeModal open={true} onOpenChange={vi.fn()} />);
    const submit = screen.getByRole("button", { name: "common.create" });
    expect(submit).toBeDisabled();

    await user.type(screen.getByLabelText(/resumes\.titleLabel/), "CV");
    expect(submit).toBeDisabled();

    await user.type(
      screen.getByLabelText(/resumes\.fileUrlLabel/),
      "https://x.test/cv.pdf",
    );
    expect(submit).toBeEnabled();
  });

  it("submits a URL-based create and calls onCreated + success", async () => {
    const user = userEvent.setup();
    const onCreated = vi.fn();
    const onOpenChange = vi.fn();
    const created = makeResume({ id: "new" });
    mockCreate.mockResolvedValue(created);
    renderWithClient(
      <CreateResumeModal
        open={true}
        onOpenChange={onOpenChange}
        onCreated={onCreated}
      />,
    );

    await user.type(screen.getByLabelText(/resumes\.titleLabel/), "CV");
    await user.type(
      screen.getByLabelText(/resumes\.fileUrlLabel/),
      "https://x.test/cv.pdf",
    );
    await user.click(screen.getByRole("button", { name: "common.create" }));

    await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
    expect(mockCreate.mock.calls[0][0]).toEqual({
      title: "CV",
      file_url: "https://x.test/cv.pdf",
      is_active: true,
    });
    await waitFor(() =>
      expect(mockShowSuccess).toHaveBeenCalledWith("resumes.createSuccess"),
    );
    expect(onCreated).toHaveBeenCalledWith(created);
  });

  it("shows a create error notification on failure", async () => {
    const user = userEvent.setup();
    mockCreate.mockRejectedValue(new Error("create failed"));
    renderWithClient(<CreateResumeModal open={true} onOpenChange={vi.fn()} />);

    await user.type(screen.getByLabelText(/resumes\.titleLabel/), "CV");
    await user.type(
      screen.getByLabelText(/resumes\.fileUrlLabel/),
      "https://x.test/cv.pdf",
    );
    await user.click(screen.getByRole("button", { name: "common.create" }));

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("create failed"),
    );
  });
});

describe("CreateResumeModal — file mode", () => {
  it("rejects non-PDF files with an error", async () => {
    const user = userEvent.setup();
    renderWithClient(<CreateResumeModal open={true} onOpenChange={vi.fn()} />);
    await user.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );

    const input = screen.getByLabelText(/resumes\.pdfFileLabel/);
    const badFile = new File(["hi"], "notes.txt", { type: "text/plain" });
    // fireEvent bypasses the input's accept filter so the component's own
    // validation path runs (user-event honors `accept` and drops the file).
    fireEvent.change(input, { target: { files: [badFile] } });

    expect(mockShowError).toHaveBeenCalledWith("resumes.onlyPdfAllowed");
  });

  it("accepts a PDF, shows its name, and uploads on submit", async () => {
    const user = userEvent.setup();
    mockUploadResume.mockResolvedValue(makeResume({ id: "up-1" }));
    mockUpdate.mockResolvedValue(makeResume({ id: "up-1" }));
    const { container } = renderWithClient(
      <CreateResumeModal open={true} onOpenChange={vi.fn()} />,
    );
    await user.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );

    const input = screen.getByLabelText(/resumes\.pdfFileLabel/);
    const pdf = new File(["%PDF-1.4"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(input, { target: { files: [pdf] } });

    // The content pre-check is async, so the selection lands a tick later.
    await waitFor(() =>
      expect(screen.getByText(/resumes\.selectedFile/)).toBeInTheDocument(),
    );
    expect(mockLooksLikePdf).toHaveBeenCalledWith(pdf);
    expect(
      screen.getByRole("button", { name: "resumes.upload" }),
    ).toBeEnabled();

    // Submit the form directly — a file set via fireEvent doesn't reliably
    // submit through a synthetic button click in jsdom.
    fireEvent.submit(container.querySelector("form")!);

    await waitFor(() => expect(mockUploadResume).toHaveBeenCalledTimes(1));
    expect(mockUploadResume.mock.calls[0][0]).toBe(pdf);
    // The title travels with the upload so the server can apply it while
    // finalizing — no follow-up update call.
    expect(mockUploadResume.mock.calls[0][2]).toBe("resume");
    expect(mockUpdate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(mockShowSuccess).toHaveBeenCalledWith("resumes.uploadSuccess"),
    );
  });

  it("rejects a file whose bytes are not a PDF, without uploading", async () => {
    const user = userEvent.setup();
    mockLooksLikePdf.mockResolvedValueOnce(false);
    renderWithClient(<CreateResumeModal open={true} onOpenChange={vi.fn()} />);
    await user.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );

    const input = screen.getByLabelText(/resumes\.pdfFileLabel/);
    const spoofed = new File(["totally not a pdf"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(input, { target: { files: [spoofed] } });

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("resumes.notARealPdf"),
    );
    expect(screen.queryByText(/resumes\.selectedFile/)).not.toBeInTheDocument();
    expect(mockUploadResume).not.toHaveBeenCalled();
  });

  // The selection renders before React flushes passive effects, which is where
  // useMutation picks up a new mutationFn. Submitting from a MutationObserver
  // lands in exactly that gap, every time.
  it("uploads with the filename title when submitted as soon as it renders", async () => {
    mockUploadResume.mockResolvedValue(makeResume({ id: "up-1" }));
    const { container } = renderWithClient(
      <CreateResumeModal open={true} onOpenChange={vi.fn()} />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );
    const observer = new MutationObserver(() => {
      if (!screen.queryByText("resumes.selectedFile:resume.pdf")) return;
      observer.disconnect();
      container.ownerDocument
        .querySelector("form")!
        .dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true }),
        );
    });
    observer.observe(document.body, { childList: true, subtree: true });

    fireEvent.change(screen.getByLabelText(/resumes\.pdfFileLabel/), {
      target: {
        files: [
          new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" }),
        ],
      },
    });

    await waitFor(() => expect(mockUploadResume).toHaveBeenCalledTimes(1));
    expect(mockUploadResume.mock.calls[0][2]).toBe("resume");
  });

  it("keeps a title typed while the picked file is still being checked", async () => {
    const user = userEvent.setup();
    let finishCheck: (isPdf: boolean) => void = () => {};
    mockLooksLikePdf.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        finishCheck = resolve;
      }),
    );
    renderWithClient(<CreateResumeModal open={true} onOpenChange={vi.fn()} />);
    await user.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );
    await user.upload(
      screen.getByLabelText(/resumes\.pdfFileLabel/),
      new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" }),
    );

    await user.type(screen.getByLabelText(/resumes\.titleLabel/), "My CV");
    finishCheck(true);

    await screen.findByText("resumes.selectedFile:resume.pdf");
    expect(screen.getByLabelText(/resumes\.titleLabel/)).toHaveValue("My CV");
  });

  /**
   * Reading the picked file can fail outright — it was moved, the volume was
   * unmounted, the browser refused. That rejection used to escape the change
   * handler as an unhandled promise rejection, leaving the selection
   * half-applied and the customer with no idea why nothing happened.
   */
  it("rejects a file that cannot be read, the same way as a spoofed one", async () => {
    const user = userEvent.setup();
    mockLooksLikePdf.mockRejectedValueOnce(
      new DOMException("The requested file could not be read", "NotReadableError"),
    );
    renderWithClient(<CreateResumeModal open={true} onOpenChange={vi.fn()} />);
    await user.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );

    const input = screen.getByLabelText(/resumes\.pdfFileLabel/);
    const unreadable = new File(["%PDF-1.4"], "resume.pdf", {
      type: "application/pdf",
    });
    fireEvent.change(input, { target: { files: [unreadable] } });

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("resumes.notARealPdf"),
    );
    expect(screen.queryByText(/resumes\.selectedFile/)).not.toBeInTheDocument();
    expect(mockUploadResume).not.toHaveBeenCalled();
  });

  it("clears the selection so the failed file cannot be submitted", async () => {
    const user = userEvent.setup();
    mockLooksLikePdf.mockRejectedValueOnce(new Error("read failed"));
    const { container } = renderWithClient(
      <CreateResumeModal open={true} onOpenChange={vi.fn()} />,
    );
    await user.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );

    const input = screen.getByLabelText(/resumes\.pdfFileLabel/);
    fireEvent.change(input, {
      target: {
        files: [
          new File(["%PDF-1.4"], "resume.pdf", { type: "application/pdf" }),
        ],
      },
    });
    await waitFor(() => expect(mockShowError).toHaveBeenCalled());

    fireEvent.submit(container.querySelector("form")!);

    expect(mockUploadResume).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "resumes.upload" }),
    ).toBeDisabled();
  });

  // A file picked again after a failure has to be accepted normally.
  it("accepts the next file after a read failure", async () => {
    const user = userEvent.setup();
    mockLooksLikePdf.mockRejectedValueOnce(new Error("read failed"));
    renderWithClient(<CreateResumeModal open={true} onOpenChange={vi.fn()} />);
    await user.click(
      screen.getByRole("button", { name: "resumes.uploadPdfOption" }),
    );

    const input = screen.getByLabelText(/resumes\.pdfFileLabel/);
    fireEvent.change(input, {
      target: {
        files: [new File(["%PDF"], "bad.pdf", { type: "application/pdf" })],
      },
    });
    await waitFor(() => expect(mockShowError).toHaveBeenCalled());

    fireEvent.change(input, {
      target: {
        files: [new File(["%PDF-1.4"], "good.pdf", { type: "application/pdf" })],
      },
    });

    await waitFor(() =>
      expect(screen.getByText(/resumes\.selectedFile/)).toBeInTheDocument(),
    );
  });
});

describe("EditResumeModal", () => {
  it("prefills fields and submits update with title/is_active/file_url", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    mockUpdate.mockResolvedValue(makeResume());
    renderWithClient(
      <EditResumeModal
        open={true}
        onOpenChange={onOpenChange}
        resume={makeResume({ title: "Old Title" })}
      />,
    );

    const titleInput = screen.getByLabelText(/resumes\.titleLabel/);
    expect(titleInput).toHaveValue("Old Title");
    await user.clear(titleInput);
    await user.type(titleInput, "New Title");
    await user.click(screen.getByRole("button", { name: "common.save" }));

    await waitFor(() =>
      expect(mockUpdate).toHaveBeenCalledWith("r-1", {
        title: "New Title",
        is_active: true,
      }),
    );
    await waitFor(() =>
      expect(mockShowSuccess).toHaveBeenCalledWith("resumes.updateSuccess"),
    );
  });

  it("omits file_url for s3-stored resumes", async () => {
    const user = userEvent.setup();
    mockUpdate.mockResolvedValue(makeResume());
    renderWithClient(
      <EditResumeModal
        open={true}
        onOpenChange={vi.fn()}
        resume={makeResume({ storage_type: "s3", file_url: null })}
      />,
    );

    await user.click(screen.getByRole("button", { name: "common.save" }));

    await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1));
    expect(mockUpdate.mock.calls[0][1]).not.toHaveProperty("file_url");
  });

  it("shows an update error notification", async () => {
    const user = userEvent.setup();
    mockUpdate.mockRejectedValue(new Error("update failed"));
    renderWithClient(
      <EditResumeModal
        open={true}
        onOpenChange={vi.fn()}
        resume={makeResume()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "common.save" }));

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("update failed"),
    );
  });
});

describe("DeleteResumeModal", () => {
  it("shows the in-use warning when applications_count > 0", () => {
    renderWithClient(
      <DeleteResumeModal
        open={true}
        onOpenChange={vi.fn()}
        resume={makeResume({ applications_count: 3 })}
      />,
    );
    expect(screen.getByText("resumes.inUseWarning")).toBeInTheDocument();
  });

  it("shows the plain delete warning when unused", () => {
    renderWithClient(
      <DeleteResumeModal
        open={true}
        onOpenChange={vi.fn()}
        resume={makeResume({ applications_count: 0 })}
      />,
    );
    expect(screen.getByText("resumes.deleteWarning")).toBeInTheDocument();
  });

  it("deletes and closes on confirm", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    mockDelete.mockResolvedValue(undefined);
    renderWithClient(
      <DeleteResumeModal
        open={true}
        onOpenChange={onOpenChange}
        resume={makeResume()}
      />,
    );

    // the destructive confirm button carries the resumes.delete label
    const buttons = screen.getAllByRole("button", { name: "resumes.delete" });
    await user.click(buttons[buttons.length - 1]);

    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith("r-1"));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(mockShowSuccess).toHaveBeenCalledWith("resumes.deleteSuccess");
  });

  it("surfaces a delete error", async () => {
    const user = userEvent.setup();
    mockDelete.mockRejectedValue(new Error("delete failed"));
    renderWithClient(
      <DeleteResumeModal
        open={true}
        onOpenChange={vi.fn()}
        resume={makeResume()}
      />,
    );

    const buttons = screen.getAllByRole("button", { name: "resumes.delete" });
    await user.click(buttons[buttons.length - 1]);

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("delete failed"),
    );
  });
});

describe("RenameBuilderResumeModal", () => {
  it("prefills the title and renames on submit", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    mockBuilderUpdate.mockResolvedValue(makeBuilder());
    renderWithClient(
      <RenameBuilderResumeModal
        open={true}
        onOpenChange={onOpenChange}
        resume={makeBuilder()}
      />,
    );

    const input = screen.getByLabelText(/resumes\.titleLabel/);
    expect(input).toHaveValue("Built Resume");
    await user.clear(input);
    await user.type(input, "Renamed Builder");
    await user.click(screen.getByRole("button", { name: "common.save" }));

    await waitFor(() =>
      expect(mockBuilderUpdate).toHaveBeenCalledWith("b-1", {
        title: "Renamed Builder",
      }),
    );
    await waitFor(() =>
      expect(mockShowSuccess).toHaveBeenCalledWith("resumes.updateSuccess"),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does not submit when the title is only whitespace", async () => {
    const user = userEvent.setup();
    mockBuilderUpdate.mockResolvedValue(makeBuilder());
    renderWithClient(
      <RenameBuilderResumeModal
        open={true}
        onOpenChange={vi.fn()}
        resume={makeBuilder()}
      />,
    );

    const input = screen.getByLabelText(/resumes\.titleLabel/);
    await user.clear(input);
    await user.type(input, "   ");
    await user.click(screen.getByRole("button", { name: "common.save" }));

    // trimmed empty -> mutation must not fire
    expect(mockBuilderUpdate).not.toHaveBeenCalled();
  });

  it("updates and invalidates the renamed detail and shared list while preserving unrelated details", async () => {
    const user = userEvent.setup();
    mockBuilderUpdate.mockResolvedValue(makeBuilder());
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    queryClient.setQueryData(resumeQueryKeys.builderList(), [makeBuilder()]);
    queryClient.setQueryData(resumeQueryKeys.builderDetail("b-1"), {
      ...makeBuilder(),
    });
    queryClient.setQueryData(resumeQueryKeys.builderDetail("unrelated"), {
      ...makeBuilder(), id: "unrelated", title: "Other resume",
    });

    render(
      <QueryClientProvider client={queryClient}>
        <RenameBuilderResumeModal
          open={true}
          onOpenChange={vi.fn()}
          resume={makeBuilder()}
        />
      </QueryClientProvider>,
    );

    const input = screen.getByLabelText(/resumes\.titleLabel/);
    await user.clear(input);
    await user.type(input, "Renamed Builder");
    await user.click(screen.getByRole("button", { name: "common.save" }));

    await waitFor(() =>
      expect(
        queryClient.getQueryState(resumeQueryKeys.builderList())?.isInvalidated,
      ).toBe(true),
    );
    expect(
      queryClient.getQueryState(resumeQueryKeys.builderDetail("b-1"))
        ?.isInvalidated,
    ).toBe(true);
    expect(queryClient.getQueryData<{title: string}>(resumeQueryKeys.builderDetail("b-1"))?.title).toBe("Renamed Builder");
    expect(queryClient.getQueryState(resumeQueryKeys.builderDetail("unrelated"))?.isInvalidated).toBe(false);
    expect(queryClient.getQueryData<{title: string}>(resumeQueryKeys.builderDetail("unrelated"))?.title).toBe("Other resume");
  });

  it("surfaces a rename error", async () => {
    const user = userEvent.setup();
    mockBuilderUpdate.mockRejectedValue(new Error("rename failed"));
    renderWithClient(
      <RenameBuilderResumeModal
        open={true}
        onOpenChange={vi.fn()}
        resume={makeBuilder()}
      />,
    );

    await user.click(screen.getByRole("button", { name: "common.save" }));

    await waitFor(() =>
      expect(mockShowError).toHaveBeenCalledWith("rename failed"),
    );
  });
});


it("sends an explicit empty external URL and retains the cleared draft after a failed save", async () => {
  mockUpdate.mockRejectedValue(new Error("synthetic failure"));
  const user = userEvent.setup();
  renderWithClient(<EditResumeModal open resume={makeResume()} onOpenChange={vi.fn()} />);
  const url = screen.getByLabelText(/resumes.fileUrlEditLabel/);
  await user.clear(url);
  await user.click(screen.getByRole("button", { name: "common.save" }));
  await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith("r-1", { title: "My Resume", is_active: true, file_url: "" }));
  expect(url).toHaveValue("");
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});
