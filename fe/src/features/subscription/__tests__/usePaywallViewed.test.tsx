import { StrictMode } from "react";
import { renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePaywallViewed } from "../usePaywallViewed";

afterEach(() => vi.unstubAllGlobals());

it("reports each visible impression once, including across effect replay", () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", request);
  const mount = (visible: boolean) => renderHook(
    ({ visible }) => usePaywallViewed("jobs", visible),
    { initialProps: { visible }, wrapper: StrictMode },
  );
  const first = mount(false);
  expect(request).not.toHaveBeenCalled();
  first.rerender({ visible: true });
  first.rerender({ visible: true });
  expect(request).toHaveBeenCalledTimes(1);
  first.rerender({ visible: false });
  first.rerender({ visible: true });
  expect(request).toHaveBeenCalledTimes(2);
  first.unmount();
  mount(true);
  expect(request).toHaveBeenCalledTimes(3);
});

it("absorbs a rejected paywall request", async () => {
  const request = vi.fn().mockRejectedValue(new Error("offline"));
  vi.stubGlobal("fetch", request);
  renderHook(() => usePaywallViewed("ai", true));
  await Promise.resolve();
  expect(request).toHaveBeenCalledTimes(1);
});
