import { describe, it, expect, vi, beforeEach, beforeAll, afterEach } from "vitest";
import type { ReactNode } from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { resumeQueryKeys } from "@/shared/lib/resumeQueryKeys";
import { ResumeThumbnail } from "./ResumeThumbnail";

const { mockListFull, mockGetById } = vi.hoisted(() => ({
  mockListFull: vi.fn(),
  mockGetById: vi.fn(),
}));

vi.mock("@/services/resumeBuilderService", () => ({
  resumeBuilderService: {
    listFull: mockListFull,
    getById: mockGetById,
  },
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

const KNOWN_TEMPLATE = "00000000-0000-0000-0000-000000000001";

vi.mock("../lib/templateRegistry", () => ({
  TEMPLATE_MAP: {
    "00000000-0000-0000-0000-000000000001": () => (
      <div data-testid="template">Template</div>
    ),
  },
}));

vi.mock("./preview/ProfessionalTemplate", () => ({
  ProfessionalTemplate: () => (
    <div data-testid="professional-template">Professional</div>
  ),
}));

vi.mock("./preview/ResumePreviewContext", () => ({
  ResumePreviewProvider: ({
    value,
    children,
  }: {
    value: { id: string };
    children: ReactNode;
  }) => (
    <div data-testid="preview-provider" data-resume-id={value.id}>
      {children}
    </div>
  ),
}));

/** Records every observed element so a test can scroll it into view. */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly elements = new Set<Element>();
  readonly callback: IntersectionObserverCallback;
  readonly options: IntersectionObserverInit | undefined;
  constructor(
    callback: IntersectionObserverCallback,
    options?: IntersectionObserverInit,
  ) {
    this.callback = callback;
    this.options = options;
    FakeIntersectionObserver.instances.push(this);
  }
  observe(element: Element) {
    this.elements.add(element);
  }
  unobserve(element: Element) {
    this.elements.delete(element);
  }
  disconnect() {
    this.elements.clear();
  }
  takeRecords() {
    return [];
  }
  static showAll() {
    for (const observer of [...FakeIntersectionObserver.instances]) {
      const entries = [...observer.elements].map(
        (target) => ({ target, isIntersecting: true }) as IntersectionObserverEntry,
      );
      if (entries.length > 0) {
        observer.callback(entries, observer as unknown as IntersectionObserver);
      }
    }
  }
}

function resume(id: string, templateId = KNOWN_TEMPLATE) {
  return {
    id,
    template_id: templateId,
    font_family: "Georgia",
    margin_top: 40,
    margin_right: 40,
    margin_bottom: 40,
    margin_left: 40,
    spacing: 100,
  };
}

function renderCards(
  cards: { id: string; templateId?: string }[],
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  const view = render(
    <QueryClientProvider client={client}>
      {cards.map((card) => (
        <ResumeThumbnail
          key={card.id}
          resumeId={card.id}
          templateId={card.templateId ?? KNOWN_TEMPLATE}
        />
      ))}
    </QueryClientProvider>,
  );
  return { ...view, client };
}

const originalIntersectionObserver = globalThis.IntersectionObserver;

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

describe("ResumeThumbnail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FakeIntersectionObserver.instances = [];
    globalThis.IntersectionObserver =
      FakeIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  afterEach(() => {
    globalThis.IntersectionObserver = originalIntersectionObserver;
  });

  it("renders the loading skeleton and requests nothing before it is visible", () => {
    mockListFull.mockResolvedValue([resume("resume-1")]);
    const { container } = renderCards([{ id: "resume-1" }]);

    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
    expect(mockListFull).not.toHaveBeenCalled();
    expect(mockGetById).not.toHaveBeenCalled();
    // Fetch when the card itself scrolls into view, not ahead of it.
    expect(FakeIntersectionObserver.instances[0]?.options?.rootMargin).toBeUndefined();
  });

  it("loads many thumbnails with one request and gives each card its own resume", async () => {
    mockListFull.mockResolvedValue([
      resume("resume-1"),
      resume("resume-2"),
      resume("resume-3"),
    ]);
    renderCards([{ id: "resume-3" }, { id: "resume-1" }, { id: "resume-2" }]);

    act(() => FakeIntersectionObserver.showAll());

    await waitFor(() =>
      expect(screen.getAllByTestId("preview-provider")).toHaveLength(3),
    );
    expect(
      screen
        .getAllByTestId("preview-provider")
        .map((node) => node.getAttribute("data-resume-id")),
    ).toEqual(["resume-3", "resume-1", "resume-2"]);
    expect(screen.getAllByTestId("template")).toHaveLength(3);
    expect(mockListFull).toHaveBeenCalledTimes(1);
    expect(mockGetById).not.toHaveBeenCalled();
  });

  it("falls back to ProfessionalTemplate for unknown templateId", async () => {
    mockListFull.mockResolvedValue([resume("resume-1", "unknown-template")]);
    renderCards([{ id: "resume-1", templateId: "unknown-template" }]);

    act(() => FakeIntersectionObserver.showAll());

    expect(await screen.findByTestId("professional-template")).toBeInTheDocument();
  });

  it("refetches once when the loaded batch lacks the card's resume", async () => {
    mockListFull
      .mockResolvedValueOnce([resume("resume-1")])
      .mockResolvedValueOnce([resume("resume-1"), resume("resume-2")]);
    renderCards([{ id: "resume-1" }, { id: "resume-2" }]);

    act(() => FakeIntersectionObserver.showAll());

    await waitFor(() =>
      expect(screen.getAllByTestId("preview-provider")).toHaveLength(2),
    );
    expect(mockListFull).toHaveBeenCalledTimes(2);
  });

  it("does not keep refetching a resume the server no longer has", async () => {
    mockListFull.mockResolvedValue([resume("resume-1")]);
    const { container } = renderCards([{ id: "resume-1" }, { id: "gone" }]);

    act(() => FakeIntersectionObserver.showAll());

    await screen.findByTestId("preview-provider");
    await waitFor(() => expect(mockListFull).toHaveBeenCalledTimes(2));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mockListFull).toHaveBeenCalledTimes(2);
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(1);
  });

  it("loads on mount where IntersectionObserver is unavailable", async () => {
    // @ts-expect-error -- simulate a browser without the API
    delete globalThis.IntersectionObserver;
    mockListFull.mockResolvedValue([resume("resume-1")]);
    renderCards([{ id: "resume-1" }]);

    expect(await screen.findByTestId("template")).toBeInTheDocument();
    expect(mockListFull).toHaveBeenCalledTimes(1);
  });

  it("never writes the editor's per-resume cache entry", async () => {
    mockListFull.mockResolvedValue([resume("resume-1")]);
    const { client } = renderCards([{ id: "resume-1" }]);

    act(() => FakeIntersectionObserver.showAll());

    await screen.findByTestId("template");
    expect(client.getQueryState(resumeQueryKeys.builderDetail("resume-1"))).toBeUndefined();
  });
});
