"use client";

import { useEffect, useRef } from "react";
import Script from "next/script";

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: { sitekey: string }) => string;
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
export function TurnstileWidget({ resetSignal }: { resetSignal?: unknown }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const isFirstSignal = useRef(true);

  function renderWidget() {
    if (!siteKey || !containerRef.current || !window.turnstile || widgetId.current !== null) return;
    widgetId.current = window.turnstile.render(containerRef.current, { sitekey: siteKey });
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
    </>
  );
}
