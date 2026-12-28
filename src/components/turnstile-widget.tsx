"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import { useTranslations } from "next-intl";
import * as Sentry from "@sentry/nextjs";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          "error-callback"?: (code: string) => boolean | void;
          callback?: (token: string) => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

// Supabase captcha protection is on, so the token this widget puts in the
// form (hidden cf-turnstile-response input) is required for sign-up,
// sign-in and password reset.
//
// Rendered explicitly rather than with Turnstile's implicit mode: implicit
// mode only scans the page once, when the script first loads, so a widget
// on a page reached by client-side navigation (login -> "forgot password")
// never rendered. Every reset/remove targets this widget's own id -- a bare
// reset() with no widget on the page throws and took down the whole page.
//
// When the check can't run in the visitor's browser (error codes 300xxx /
// 600xxx: privacy or ad-blocking settings, e.g. Samsung Internet's), Turnstile
// calls error-callback. Without one it throws an unhandled error and the
// form just fails with no token and no explanation. We show what to do and
// a retry button, and log it to Sentry as a warning with the code.
export function TurnstileWidget({ resetSignal }: { resetSignal?: unknown }) {
  const t = useTranslations("Auth");
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const isFirstSignal = useRef(true);
  const [failed, setFailed] = useState(false);

  function renderWidget() {
    if (!siteKey || !containerRef.current || !window.turnstile || widgetId.current !== null) return;
    widgetId.current = window.turnstile.render(containerRef.current, {
      sitekey: siteKey,
      callback: () => setFailed(false),
      "error-callback": (code) => {
        setFailed(true);
        Sentry.captureMessage(`Turnstile check failed in the browser (${code})`, {
          level: "warning",
          tags: { turnstile_error: code },
        });
        return true; // handled: don't throw
      },
    });
  }

  function retry() {
    setFailed(false);
    if (widgetId.current === null) return renderWidget();
    try {
      window.turnstile?.reset(widgetId.current);
    } catch {
      // widget gone: render a new one
      widgetId.current = null;
      renderWidget();
    }
  }

  useEffect(() => {
    // Script already loaded (client-side navigation): render now. Otherwise
    // the Script's onReady below does it.
    renderWidget();
    return () => {
      if (widgetId.current !== null) {
        try {
          window.turnstile?.remove(widgetId.current);
        } catch {
          // already gone
        }
        widgetId.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tokens are single-use: after each form result (wrong password etc.)
  // get a fresh one instead of resubmitting the spent token. Skips the
  // initial state, which isn't a result.
  useEffect(() => {
    if (isFirstSignal.current) {
      isFirstSignal.current = false;
      return;
    }
    if (widgetId.current === null) return;
    try {
      window.turnstile?.reset(widgetId.current);
    } catch {
      // widget not ready yet -- it will have a fresh token when it is
    }
  }, [resetSignal]);

  if (!siteKey) return null;

  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={renderWidget}
      />
      <div ref={containerRef} />
      {failed && (
        <div role="alert" className="rounded-md bg-subtle px-3.5 py-3 text-[13px] leading-[1.5] text-ink">
          <p>{t("captchaFailed")}</p>
          <button type="button" onClick={retry} className="mt-2 font-medium text-action underline underline-offset-2">
            {t("captchaRetry")}
          </button>
        </div>
      )}
    </>
  );
}
