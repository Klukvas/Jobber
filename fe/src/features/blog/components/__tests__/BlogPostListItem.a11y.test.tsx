import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { BlogPostListItem } from "../BlogPostListItem";

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { language: "en" },
  }),
}));

const posts = [
  {
    slug: "first-post",
    title: "First Post",
    description: "One",
    date: "2025-01-15T00:00:00Z",
    tags: ["React"],
    lang: "en",
    content: "# One",
  },
  {
    slug: "second-post",
    title: "Second Post",
    description: "Two",
    date: "2025-02-15T00:00:00Z",
    tags: [],
    lang: "en",
    content: "# Two",
  },
];

/**
 * Every blog index entry used to carry a second, empty `<a class="absolute inset-0">` over
 * the whole of it. It duplicated the destination of the title link right above
 * it and had nothing inside to name it, so `/blog` offered one anonymous link
 * per post — announced as "link", with no way to tell one from another.
 *
 * The real router is used rather than a stubbed `Link`, because the fix is in
 * the markup: a stub that renders `<a href>` and drops everything else would
 * pass whatever the component did.
 */
describe("BlogPostListItem accessibility", () => {
  function renderList() {
    return render(
      <MemoryRouter>
        <ol>
          {posts.map((post) => (
            <BlogPostListItem key={post.slug} post={post} />
          ))}
        </ol>
      </MemoryRouter>,
    );
  }

  it("offers exactly one link per post", () => {
    renderList();

    expect(screen.getAllByRole("link")).toHaveLength(posts.length);
  });

  it("names every link with the post it opens", () => {
    renderList();

    expect(screen.getByRole("link", { name: "First Post" })).toHaveAttribute(
      "href",
      "/blog/first-post",
    );
    expect(screen.getByRole("link", { name: "Second Post" })).toHaveAttribute(
      "href",
      "/blog/second-post",
    );
  });

  it("leaves no anchor without an accessible name", () => {
    const { container } = renderList();

    const unnamed = Array.from(container.querySelectorAll("a")).filter(
      (anchor) => anchor.textContent?.trim() === "",
    );
    expect(unnamed).toEqual([]);
  });

  it("hides no link from assistive technology", () => {
    const { container } = renderList();

    expect(container.querySelectorAll('a[aria-hidden="true"]')).toHaveLength(0);
  });

  it("nests no link inside another", () => {
    const { container } = renderList();

    expect(container.querySelectorAll("a a")).toHaveLength(0);
  });

  it("gives the keyboard one stop per post, in reading order", async () => {
    const user = userEvent.setup();
    const { container } = renderList();

    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "First Post" }),
    );

    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "Second Post" }),
    );

    // Nothing else in a row answers a Tab — the anonymous overlays are gone.
    await user.tab();
    expect(container.contains(document.activeElement)).toBe(false);
  });

  it("keeps the whole row clickable", () => {
    renderList();

    const link = screen.getByRole("link", { name: "First Post" });
    // The row-wide target is the link's own stretched pseudo-element, so the
    // area survives without a second anchor in the accessibility tree.
    expect(link.className).toContain("after:absolute");
    expect(link.className).toContain("after:inset-0");
    expect(link.closest("li")?.className).toContain("relative");
  });

  it("is a flat list, not a stack of cards", () => {
    renderList();

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(posts.length);
    for (const item of items) {
      expect(item.className).toContain(
        "border-[hsl(var(--landing-line-soft))]",
      );
      expect(item.className).not.toMatch(/\bshadow|\brounded|bg-card/);
      expect(item.querySelector("article")).not.toBeNull();
    }
  });

  it("shows a visible focus ring on the post link", () => {
    renderList();

    const link = screen.getByRole("link", { name: "First Post" });
    expect(link.className).toContain("focus-visible:ring-2");
  });

  it("dates each post with a machine-readable <time>", () => {
    const { container } = renderList();

    const times = container.querySelectorAll("time");
    expect(times).toHaveLength(posts.length);
    expect(times[0]).toHaveAttribute("datetime", "2025-01-15T00:00:00Z");
  });

  it("has no hover-only Read more and no tags or icons", () => {
    const { container } = renderList();

    expect(screen.queryByText("blog.readMore")).not.toBeInTheDocument();
    expect(screen.queryByText("React")).not.toBeInTheDocument();
    expect(container.querySelector("svg")).toBeNull();
  });
});
