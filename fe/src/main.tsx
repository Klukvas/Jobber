import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Providers } from "./app/providers";
import { initSentry } from "./shared/lib/sentry";
import { captureFirstTouch } from "./shared/lib/attribution";
import { initAnalyticsIfConsented } from "./shared/lib/consent";
import "./app/fonts";
import "./index.css";

captureFirstTouch();
initSentry();
// GA4/PostHog/Metrilark start only after the user opts in via the cookie banner
// (consent.ts) — returning visitors who accepted get them right away.
initAnalyticsIfConsented();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Providers />
  </StrictMode>,
);
