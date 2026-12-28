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

  it("dims the light screenshot in the dark theme when there is no dark one", () => {
    render(<BrowserMockup {...defaultProps} />);
    expect(screen.getByAltText("Screenshot")).toHaveClass("dark:brightness-[.92]");
  });

  it("shows the dark screenshot instead of dimming when one is given", () => {
    render(<BrowserMockup {...defaultProps} darkSrc="/screenshot.dark.png" />);
    const [light, dark] = screen.getAllByAltText("Screenshot");
    expect(light).toHaveAttribute("src", "/screenshot.png");
    expect(light).toHaveClass("dark:hidden");
    expect(light).not.toHaveClass("dark:brightness-[.92]");
    expect(dark).toHaveAttribute("src", "/screenshot.dark.png");
    expect(dark).toHaveClass("hidden", "dark:block");
  });

  it("loads a priority shot at high priority", () => {
    render(<BrowserMockup {...defaultProps} priority />);
    const img = screen.getByAltText("Screenshot");
    expect(img).toHaveAttribute("loading", "lazy");
    expect(img).toHaveAttribute("fetchpriority", "high");
  });

  it("passes priority and srcset through to the themed twins", () => {
    render(
      <BrowserMockup
        {...defaultProps}
        darkSrc="/screenshot.dark.png"
        srcSet="/s@1280.png 1280w, /s.png 2560w"
        darkSrcSet="/s.dark@1280.png 1280w, /s.dark.png 2560w"
        sizes="100vw"
        priority
      />,
    );
    const [light, dark] = screen.getAllByAltText("Screenshot");
    expect(light).toHaveAttribute("fetchpriority", "high");
    expect(light).toHaveAttribute("srcset", "/s@1280.png 1280w, /s.png 2560w");
    expect(dark).toHaveAttribute("fetchpriority", "high");
    expect(dark).toHaveAttribute("srcset", "/s.dark@1280.png 1280w, /s.dark.png 2560w");
    expect(dark).toHaveAttribute("sizes", "100vw");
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
