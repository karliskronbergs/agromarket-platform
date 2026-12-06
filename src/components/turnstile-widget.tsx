"use client";

import { useEffect } from "react";
import Script from "next/script";

declare global {
  interface Window {
    turnstile?: { reset: () => void };
  }
}

// Supabase captcha protection is on, so the token this widget puts in the
// form (cf-turnstile-response) is required for sign-up, sign-in and
// password reset. Tokens are single-use: pass the form's action state as
// resetSignal so a failed attempt (wrong password etc.) gets a fresh token
// instead of resubmitting the spent one.
export function TurnstileWidget({ resetSignal }: { resetSignal?: unknown }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (resetSignal) window.turnstile?.reset();
  }, [resetSignal]);

  if (!siteKey) return null;

  return (
    <>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
      <div className="cf-turnstile" data-sitekey={siteKey} />
    </>
  );
}
