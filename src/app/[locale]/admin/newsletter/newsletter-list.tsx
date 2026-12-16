"use client";

import { useTranslations } from "next-intl";
import type { NewsletterSubscriber } from "@/lib/supabase/admin";

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

function downloadCsv(rows: NewsletterSubscriber[]) {
  const lines = [
    ["email", "language", "consent_at", "registered_at"].join(","),
    ...rows.map((r) => [r.email, r.locale, r.consentAt ?? "", r.createdAt].map(csvCell).join(",")),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lauks24-newsletter-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function NewsletterList({ subscribers }: { subscribers: NewsletterSubscriber[] }) {
  const t = useTranslations("Admin");
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-[15px] font-semibold text-[#2b2a24]">
          {t("newsletterCount", { count: subscribers.length })}
        </span>
        <button
          type="button"
          disabled={subscribers.length === 0}
          onClick={() => downloadCsv(subscribers)}
          className="rounded-md border border-[#d9d3c7] bg-white px-3 py-1.5 text-sm font-medium text-[#55503f] disabled:opacity-50"
        >
          {t("exportCsv")}
        </button>
      </div>
      {subscribers.length === 0 ? (
        <p className="text-sm text-[#55503f]">{t("newsletterNone")}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#e7e2d8] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#e7e2d8] text-xs text-[#7a7566]">
              <tr>
                <th className="px-4 py-2 font-medium">E-pasts</th>
                <th className="px-4 py-2 font-medium">{t("newsletterLanguage")}</th>
                <th className="px-4 py-2 font-medium">{t("newsletterSince")}</th>
              </tr>
            </thead>
            <tbody>
              {subscribers.map((s) => (
                <tr key={s.email} className="border-b border-[#f0ece4] last:border-0">
                  <td className="px-4 py-2 text-[#2b2a24]">{s.email}</td>
                  <td className="px-4 py-2 uppercase text-[#55503f]">{s.locale}</td>
                  <td className="px-4 py-2 text-[#55503f]">{s.consentAt ? s.consentAt.slice(0, 10) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
