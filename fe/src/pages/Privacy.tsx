import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/shared/lib/supportContact";
import { PublicPageShell } from "@/features/home/components/PublicPageShell";
import {
  PUBLIC_H1,
  PUBLIC_H3,
  PUBLIC_HERO,
  PUBLIC_INLINE_LINK,
  PUBLIC_READING,
} from "@/features/home/lib/publicStyles";
import { cn } from "@/shared/lib/utils";
import { usePageMeta } from "@/shared/lib/usePageMeta";
import { ContentLanguageNotice } from "@/shared/ui/ContentLanguageNotice";

const BODY_TEXT =
  "text-[17px] leading-[1.65] text-[hsl(var(--landing-ink-secondary))]";
const HEADING = cn(PUBLIC_H3, "mb-3 text-foreground");

export default function Privacy() {
  const { i18n } = useTranslation();
  const { pathname } = useLocation();
  usePageMeta({ title: "Privacy Policy — Cursopus" });

  // Legal text is published in English only; lang tells assistive technology
  // and translators which language the body is in.
  return (
    <PublicPageShell contentLang="en" returnPath={pathname}>
      <div className={cn(PUBLIC_READING, PUBLIC_HERO, "min-w-0", BODY_TEXT)}>
        <div lang={i18n.language}>
          <ContentLanguageNotice contentLanguage="en" />
        </div>
        <h1 className={cn(PUBLIC_H1, "mb-8 text-foreground")}>Privacy Policy</h1>
        <p className="mb-4 text-sm text-muted-foreground">
          Last updated: December 30, 2026
        </p>

        <section className="mb-8">
          <h2 className={HEADING}>1. Overview</h2>
          <p>
            Cursopus (&quot;we&quot;, &quot;our&quot;, &quot;us&quot;) is a personal job
            application tracking service available at cursopus.com and as a
            Chrome browser extension. This policy describes how we collect, use,
            and protect your data.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>2. Data We Collect</h2>
          <ul className="ml-6 list-disc space-y-2">
            <li>
              <strong>Account information:</strong> email address, name, and
              hashed password when you register.
            </li>
            <li>
              <strong>Job data:</strong> job titles, company names, URLs, notes,
              and application details you save to your account.
            </li>
            <li>
              <strong>Page content (extension only):</strong> when you click
              &quot;Import This Job&quot;, the text content of the current web
              page is sent to our server for AI-powered parsing. Relevant page text is also sent to Anthropic for AI parsing when that path is used.
            </li>
            <li>
              <strong>Resume and AI content:</strong> uploaded resume files and links, builder resume
              sections, cover letters, job descriptions, interview practice answers and AI results
              and operation records created when you use these features.
            </li>
            <li>
              <strong>Authentication and preferences:</strong> authentication cookies and locally
              stored extension tokens, language and theme preferences, and cookie consent choices.
            </li>
            <li>
              <strong>Billing and support:</strong> subscription and payment identifiers, billing
              status, and messages you send to support.
            </li>
            <li>
              <strong>Signup and product analytics.</strong> When you register, we store your signup source,
              campaign medium and name, referral label, landing path and referring hostname on your account regardless of your cookie choice.
              We also record when you complete resume tailoring, see an upgrade prompt or start checkout.
              Our legal basis is our legitimate interest in understanding how people find and use Cursopus.
              We delete these records with your account. To request deletion, email{" "}
              <a href={SUPPORT_MAILTO} className={PUBLIC_INLINE_LINK}>{SUPPORT_EMAIL}</a>.
              We keep first-visit details in memory for the
              page session. With analytics consent, we also save them in first-party browser storage for
              30 days. We never share this first-touch record with third parties.
            </li>
            <li>
              <strong>Browser usage data (only if you accept analytics cookies):</strong> the pages you
              visit, how long a public page was visible, whether you signed up, verified your email, started a checkout or bought a
              plan, your device and browser type, and your account ID once you sign in.
            </li>
            <li>
              <strong>Error reports:</strong> what went wrong, the page it happened on, your device
              and browser type, and your account ID if you are signed in.
            </li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>3. How We Use Your Data</h2>
          <ul className="ml-6 list-disc space-y-2">
            <li>To provide and maintain the job tracking service.</li>
            <li>
              To run the AI features you request: job and resume parsing, resume tailoring and suggestions,
              cover letter generation, resume matching and interview preparation. Relevant resume,
              job, letter or interview content is sent to Anthropic for those operations.
            </li>
            <li>To authenticate you and secure your account.</li>
            <li>To manage subscriptions and credit usage, respond to support requests and diagnose errors.</li>
            <li>To understand signup sources and use of product features. With analytics consent, we also use browser analytics to improve the service.</li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>4. Data Sharing</h2>
          <p className="mb-3">
            We do not sell your personal data. We share limited data only with the
            service providers below, and only to operate the product:
          </p>
          <ul className="ml-6 list-disc space-y-2">
            <li>
              <strong>Anthropic</strong> — relevant page text, resume content, job details, cover letters and interview practice content
              are sent to Anthropic&apos;s API to perform the AI features you request.
              Processing and retention by Anthropic are subject to{" "}
              <a
                href="https://www.anthropic.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className={PUBLIC_INLINE_LINK}
              >
                Anthropic&apos;s Privacy Policy
              </a>
              .
            </li>
            <li>
              <strong>Creem</strong> — payments for paid plans are processed by
              Creem, our Merchant of Record. When you subscribe, Creem collects
              and processes your billing information under{" "}
              <a
                href="https://www.creem.io/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className={PUBLIC_INLINE_LINK}
              >
                Creem&apos;s Privacy Policy
              </a>
              . We never see or store your full payment card details.
            </li>
            <li>
              <strong>Google Analytics</strong> — loads only if you accept analytics cookies and
              receives the pages you visit and the sign-up, email verification, checkout and
              purchase events above, without your account ID. Google may process this data in the
              United States and other countries. Advertising features are switched off.
            </li>
            <li>
              <strong>PostHog</strong> — loads only if you accept analytics cookies and receives the
              same pages and events, linked to your account ID once you sign in, so we can see how
              people move through the product. Data is stored in PostHog&apos;s EU cloud. We do not
              use its session recording or automatic capture of what is on screen.
            </li>
            <li>
              <strong>Metrilark</strong> — our own web analytics service. It loads only if you accept
              analytics cookies, and only on our public pages, not inside your account. It receives
              the public pages you visit, campaign and referral tags in their addresses, the site you
              came from, how long a page was visible, and your browser, operating system and device
              type, without your account ID. It sets no cookies and stores nothing on your device. To
              count visitors, it turns your IP address and browser details into a code that changes
              every day; it does not store the IP address itself. The data and its backups are
              stored in Germany.
            </li>
            <li>
              <strong>Sentry</strong> — error monitoring. When something breaks, an error report is
              sent to Sentry so we can fix it, whatever you chose in the cookie banner: it uses no
              cookies and is limited to the error report described above. If you accept analytics
              cookies, a sample of page load timings is sent too. We do not send your email address
              and we do not record your screen.
            </li>
            <li>
              <strong>Infrastructure and connected services</strong> — hosting, database,
              file storage and email providers process data needed to operate Cursopus.
              Providers may process data outside your country.
            </li>
          </ul>
          <p className="mt-3">
            Addresses are cleaned before they reach Google Analytics, PostHog or Sentry: query
            parameters other than campaign tags, and private identifiers in paths, are removed. Your
            email address, name, contacts, job details, resumes and cover letters are not sent to
            these three services. Metrilark receives the addresses of public pages only, without
            query parameters other than campaign and referral tags.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>5. Data Storage</h2>
          <p>
            Account and saved product data are stored in our database; uploaded files use object
            storage. Passwords are hashed with bcrypt and the public service uses HTTPS.
            Saved documents and AI results remain associated with your account until removed.
            Cancelling Pro does not delete your documents. For account deletion and retention
            questions, contact us below. Some billing, security and operational records may need
            to be retained for legal obligations or service security; provider retention is governed
            by the applicable provider terms. We do not promise immediate deletion from every
            provider or backup.
          </p>
          <p className="mt-3">
            Metrilark keeps individual page views for up to 13 months and aggregated statistics for
            up to 25 months. Deleted or expired data can remain in its encrypted backups for up to 35
            days.
          </p>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>6. Cookies</h2>
          <p className="mb-3">We use two kinds of cookies:</p>
          <ul className="ml-6 list-disc space-y-2">
            <li>
              <strong>Essential cookies</strong> — required for the service to
              work: secure, httpOnly authentication cookies that keep you signed
              in. Checkout runs on Creem&apos;s own hosted checkout page, which
              sets its own cookies for payment processing and fraud prevention
              while you are on that page. These cannot be switched off.
            </li>
            <li>
              <strong>Analytics cookies (optional)</strong> — set only after you
              accept them in the cookie banner: Google Analytics (<code>_ga</code>,{" "}
              <code>_ga_*</code>) and PostHog (<code>ph_*</code>) help us understand how the product
              is used so we can improve it. PostHog keeps the same identifier in your browser&apos;s
              local storage. If you choose &quot;Essential only&quot;, no analytics cookies are set
              and no usage data is sent to Google Analytics, PostHog or Metrilark. Metrilark uses no
              cookies, but it follows the same choice.
            </li>
          </ul>
          <p className="mt-3">
            You can change your choice at any time via the &quot;Cookie
            settings&quot; link in the footer — the banner will reappear, analytics
            stop and their cookies are removed straight away, and your new choice
            takes effect immediately. (Clearing this site&apos;s data
            in your browser also resets the choice, but signs you out too.)
          </p>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>
            7. Browser Extension Permissions
          </h2>
          <ul className="ml-6 list-disc space-y-2">
            <li>
              <strong>activeTab:</strong> read the current page when you click the
              extension.
            </li>
            <li>
              <strong>storage:</strong> store authentication tokens locally.
            </li>
            <li>
              <strong>scripting:</strong> extract page text for job parsing.
            </li>
            <li>
              <strong>alarms:</strong> refresh authentication tokens periodically.
            </li>
          </ul>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>8. Your Rights</h2>
          <p>
            You can edit or remove saved items using the product controls available for those items.
            To request account deletion, data access, correction or export, or ask about
            applicable privacy rights, contact us at{" "}
            <a
              href={SUPPORT_MAILTO}
              className={PUBLIC_INLINE_LINK}
            >
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </section>

        <section className="mb-8">
          <h2 className={HEADING}>9. Changes</h2>
          <p>
            We may update this policy from time to time. Changes will be posted on
            this page with an updated date.
          </p>
        </section>
      </div>
    </PublicPageShell>
  );
}
