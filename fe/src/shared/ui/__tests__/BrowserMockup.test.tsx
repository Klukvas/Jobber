import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { BrowserMockup } from "../BrowserMockup";

describe("BrowserMockup", () => {
  const defaultProps = {
    url: "https://example.com",
    src: "/screenshot.png",
    alt: "Screenshot",
  };

  it("renders image with alt text", () => {
    render(<BrowserMockup {...defaultProps} />);
    const img = screen.getByAltText("Screenshot");
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute("src", "/screenshot.png");
  });

  it("renders URL in address bar", () => {
    render(<BrowserMockup {...defaultProps} />);
    expect(screen.getByText("https://example.com")).toBeInTheDocument();
  });

  it("reserves image dimensions", () => {
    render(<BrowserMockup {...defaultProps} width={2560} height={1600} />);
    const img = screen.getByAltText("Screenshot");
    expect(img).toHaveAttribute("width", "2560");
    expect(img).toHaveAttribute("height", "1600");
    expect(img).toHaveAttribute("loading", "lazy");
  });

  it("frames the screenshot in a themed card with the caller's classes", () => {
    const { container } = render(
      <BrowserMockup {...defaultProps} className="min-w-0" />,
    );
    expect(container.firstChild).toHaveClass(
      "bg-card",
      "overflow-hidden",
      "min-w-0",
    );
  });
});
