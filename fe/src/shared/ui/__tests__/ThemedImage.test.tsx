import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { promoScreenshot } from "@/shared/lib/promoScreenshots";
import { ThemedImage } from "../ThemedImage";

describe("ThemedImage", () => {
  const props = {
    src: "/shot.png",
    darkSrc: "/shot.dark.png",
    alt: "Product screenshot",
    width: 2560,
    height: 1600,
  };

  it("renders a light image hidden in the dark theme and a dark one shown only there", () => {
    render(<ThemedImage {...props} />);
    const [light, dark] = screen.getAllByAltText("Product screenshot");

    expect(light).toHaveAttribute("src", "/shot.png");
    expect(light).toHaveClass("dark:hidden");
    expect(light).not.toHaveClass("hidden");

    expect(dark).toHaveAttribute("src", "/shot.dark.png");
    expect(dark).toHaveClass("hidden", "dark:block");
  });

  it("gives both images the same size, lazy loading and async decoding", () => {
    render(<ThemedImage {...props} />);
    for (const img of screen.getAllByAltText("Product screenshot")) {
      expect(img).toHaveAttribute("width", "2560");
      expect(img).toHaveAttribute("height", "1600");
      expect(img).toHaveAttribute("loading", "lazy");
      expect(img).toHaveAttribute("decoding", "async");
      expect(img).not.toHaveAttribute("aria-hidden");
    }
  });

  it("lets the dark theme override a caller's display class", () => {
    render(
      <ThemedImage
        {...props}
        className="block w-full"
        style={{ objectFit: "cover" }}
      />,
    );
    const [light, dark] = screen.getAllByAltText("Product screenshot");
    expect(light).toHaveClass("block", "w-full", "dark:hidden");
    expect(dark).toHaveClass("w-full", "hidden", "dark:block");
    expect(dark).not.toHaveClass("block");
    expect(dark).toHaveStyle({ objectFit: "cover" });
  });

  it("fetches only the light twin early for the hero, at high priority", () => {
    render(<ThemedImage {...props} priority />);
    const [light, dark] = screen.getAllByAltText("Product screenshot");
    expect(light).toHaveAttribute("loading", "eager");
    expect(light).toHaveAttribute("fetchpriority", "high");
    expect(dark).toHaveAttribute("loading", "lazy");
    expect(dark).not.toHaveAttribute("fetchpriority");
  });

  it("offers the 1280px variant of each twin through srcset", () => {
    render(
      <ThemedImage
        {...promoScreenshot("07_cover_letters.png")}
        sizes="100vw"
        alt="Product screenshot"
      />,
    );
    const [light, dark] = screen.getAllByAltText("Product screenshot");
    expect(light.getAttribute("srcset")).toMatch(
      /^\/screenshots\/07_cover_letters@1280\.png\?v=\w+ 1280w, \/screenshots\/07_cover_letters\.png\?v=\w+ 2560w$/,
    );
    expect(dark.getAttribute("srcset")).toMatch(
      /^\/screenshots\/07_cover_letters\.dark@1280\.png\?v=\w+ 1280w, \/screenshots\/07_cover_letters\.dark\.png\?v=\w+ 2560w$/,
    );
    for (const img of [light, dark]) {
      expect(img).toHaveAttribute("sizes", "100vw");
      expect(img).toHaveAttribute("width", "2560");
    }
  });
});
