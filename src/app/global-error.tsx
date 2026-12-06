"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

// Replaces the root layout when it throws, so no globals.css, fonts or
// next-intl here -- inline styles and both languages hard-coded.
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="lv">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f5f6f4",
          color: "#1d2329",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: 24,
        }}
      >
        <title>Kļūda | lauks24.lv</title>
        <div style={{ maxWidth: 420, textAlign: "center", display: "flex", flexDirection: "column", gap: 12 }}>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 600 }}>Kaut kas nogāja greizi</h1>
          <p style={{ margin: 0, color: "#5d6670", lineHeight: 1.5 }}>
            Mēs par to jau zinām. Mēģini vēlreiz pēc brīža.
            <br />
            Something went wrong -- please try again.
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 8 }}>
            <button
              type="button"
              onClick={() => retry()}
              style={{
                border: 0,
                borderRadius: 10,
                background: "#3f6e4a",
                color: "#fff",
                padding: "12px 20px",
                fontSize: 15,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Mēģināt vēlreiz
            </button>
            <a
              href="/"
              style={{
                borderRadius: 10,
                border: "1px solid #d9dee2",
                color: "#1d2329",
                padding: "12px 20px",
                fontSize: 15,
                textDecoration: "none",
              }}
            >
              Uz sākumu
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
