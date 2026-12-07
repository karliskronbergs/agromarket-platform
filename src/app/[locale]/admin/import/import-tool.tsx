"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { loadShopPreview, runShopImport, type ImportResult, type PreviewRow } from "./actions";

type Choice = { include: boolean; categoryId: string };

export function ImportTool({
  locale,
  profiles,
  categories,
}: {
  locale: string;
  profiles: { id: string; name: string }[];
  categories: { id: string; label: string }[];
}) {
  const t = useTranslations("Admin");
  const [shopUrl, setShopUrl] = useState("");
  const [profileId, setProfileId] = useState("");
  const [rows, setRows] = useState<PreviewRow[] | null>(null);
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [loading, startLoading] = useTransition();
  const [importing, startImport] = useTransition();

  function loadPreview(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    startLoading(async () => {
      const res = await loadShopPreview(shopUrl, profileId);
      if (res.error || !res.rows) {
        setError(res.error ?? "Error");
        setRows(null);
        return;
      }
      setRows(res.rows);
      setChoices(
        Object.fromEntries(
          res.rows.map((r) => [
            r.externalId,
            { include: !r.skip && !!r.suggestedCategoryId, categoryId: r.suggestedCategoryId ?? "" },
          ]),
        ),
      );
    });
  }

  const selected = useMemo(
    () =>
      Object.entries(choices)
        .filter(([, c]) => c.include && c.categoryId)
        .map(([externalId, c]) => ({ externalId, categoryId: c.categoryId })),
    [choices],
  );
  const missingCategory = Object.values(choices).filter((c) => c.include && !c.categoryId).length;

  function doImport() {
    setResult(null);
    startImport(async () => {
      setResult(await runShopImport(locale, shopUrl, profileId, selected));
    });
  }

  const setChoice = (id: string, patch: Partial<Choice>) =>
    setChoices((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const inputClass = "rounded-lg border border-[#e7e2d8] bg-white px-3 py-2 text-sm text-[#2b2a24]";

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={loadPreview} className="flex flex-wrap items-end gap-3 rounded-xl border border-[#e7e2d8] bg-white p-4">
        <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-sm text-[#55503f]">
          {t("importShopUrl")}
          <input
            id="import-shop-url"
            className={inputClass}
            value={shopUrl}
            onChange={(e) => setShopUrl(e.target.value)}
            placeholder="zalajuseklas.lv"
            required
          />
        </label>
        <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-sm text-[#55503f]">
          {t("importProfile")}
          <select
            id="import-profile"
            className={inputClass}
            value={profileId}
            onChange={(e) => setProfileId(e.target.value)}
            required
          >
            <option value="">—</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {loading ? t("importLoading") : t("importLoad")}
        </button>
      </form>

      {error && <p className="m-0 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}

      {rows && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-sm text-[#55503f]">
              {t("importSummary", { total: rows.length, selected: selected.length })}
              {missingCategory > 0 && <span className="text-danger"> · {t("importMissingCategory", { count: missingCategory })}</span>}
            </p>
            <button
              type="button"
              onClick={doImport}
              disabled={importing || selected.length === 0}
              className="rounded-lg bg-action px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {importing ? t("importRunning") : t("importRun", { count: selected.length })}
            </button>
          </div>

          {result && (
            <div className="rounded-lg border border-[#e7e2d8] bg-white px-3 py-2 text-sm text-[#2b2a24]">
              {result.error ? (
                <span className="text-danger">{result.error}</span>
              ) : (
                <>
                  {t("importDone", { created: result.created ?? 0, updated: result.updated ?? 0 })}
                  {(result.failed ?? []).length > 0 && (
                    <ul className="m-0 mt-1 pl-5 text-danger">
                      {result.failed!.map((f, i) => (
                        <li key={i}>
                          {f.title}: {f.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}

          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {rows.map((r) => {
              const c = choices[r.externalId];
              return (
                <li
                  key={r.externalId}
                  className={`flex flex-wrap items-center gap-3 rounded-xl border border-[#e7e2d8] bg-white p-3 ${c?.include ? "" : "opacity-55"}`}
                >
                  <input
                    id={`import-include-${r.externalId}`}
                    type="checkbox"
                    checked={!!c?.include}
                    onChange={(e) => setChoice(r.externalId, { include: e.target.checked })}
                    className="h-4 w-4 accent-action"
                    aria-label={r.title}
                  />
                  {r.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- external shop image, preview only
                    <img src={r.imageUrl} alt="" className="h-12 w-12 flex-shrink-0 rounded-lg object-cover" />
                  ) : (
                    <div className="h-12 w-12 flex-shrink-0 rounded-lg bg-[#f1efe6]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <a href={r.url} target="_blank" rel="noreferrer" className="truncate text-sm font-semibold text-[#2b2a24] hover:underline">
                        {r.title}
                      </a>
                      {r.existingListingId && (
                        <span className="rounded-full bg-action-soft px-2 py-0.5 text-[11px] font-semibold text-action-ink">{t("importExisting")}</span>
                      )}
                      {!r.inStock && (
                        <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">{t("importOutOfStock")}</span>
                      )}
                    </div>
                    <div className="text-xs text-[#55503f]">
                      {r.price != null ? `€${r.price.toFixed(2)}${r.priceUnit ? ` / ${r.priceUnit}` : ""}${r.plusVat ? " +PVN" : ""}` : "—"} ·{" "}
                      {r.shopCategory}
                    </div>
                  </div>
                  <select
                    id={`import-category-${r.externalId}`}
                    aria-label={t("importCategory")}
                    value={c?.categoryId ?? ""}
                    onChange={(e) => setChoice(r.externalId, { categoryId: e.target.value, include: e.target.value ? true : c?.include })}
                    className={`${inputClass} w-full max-w-[300px] text-xs ${c?.include && !c?.categoryId ? "border-danger" : ""}`}
                  >
                    <option value="">{t("importPickCategory")}</option>
                    {categories.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
