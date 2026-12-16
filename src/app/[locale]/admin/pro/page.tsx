import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatPlanDate } from "@/lib/plan";
import { PRO_FREE_MONTHS } from "@/lib/plan";
import { approvePro, declinePro, removePro } from "./actions";
import { PendingButton, ProUntilForm } from "./pro-controls";

export const dynamic = "force-dynamic";

function isPast(iso: string) {
  return new Date(iso).getTime() < Date.now();
}

// YYYY-MM-DD for the date field: the current end date, or 6 months from
// today when none is set yet.
function untilInputValue(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  if (!iso) d.setMonth(d.getMonth() + PRO_FREE_MONTHS);
  return d.toISOString().slice(0, 10);
}

type Row = {
  id: string;
  business_name: string;
  slug: string;
  is_pro: boolean;
  pro_requested_at: string | null;
  pro_request_shop_url: string | null;
  pro_request_note: string | null;
  pro_since: string | null;
  pro_until: string | null;
};

// Pro applications to approve or decline, and the current Pro profiles with
// their free-period dates (extend or remove by hand: Pro never switches off
// by itself).
export default async function AdminProPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations("Admin");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, business_name, slug, is_pro, pro_requested_at, pro_request_shop_url, pro_request_note, pro_since, pro_until")
    .or("is_pro.eq.true,pro_requested_at.not.is.null")
    .order("pro_requested_at", { ascending: true, nullsFirst: false });
  if (error) {
    // The Pro columns come from migration 0055.
    return <p className="text-sm text-[#8a4a26]">Run migration 0055 first ({error.message}).</p>;
  }
  const rows = (data ?? []) as Row[];
  const applications = rows.filter((r) => !r.is_pro);
  const pros = rows.filter((r) => r.is_pro);

  const button = "rounded-md border px-3 py-1.5 text-sm font-medium";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-lg font-semibold text-[#2b2a24]">{t("proPendingHeading")}</h2>
        {applications.length === 0 && <p className="text-sm text-[#55503f]">{t("proNoApplications")}</p>}
        {applications.map((r) => (
          <div key={r.id} className="flex flex-col gap-2 rounded-xl border border-[#e7e2d8] bg-white p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Link href={`/profiles/${r.slug}`} className="font-semibold text-[#2b2a24] underline-offset-2 hover:underline">
                {r.business_name}
              </Link>
              {r.pro_requested_at && (
                <span className="text-xs text-[#7a7566]">
                  {t("proRequested", { date: formatPlanDate(r.pro_requested_at, locale) })}
                </span>
              )}
            </div>
            {r.pro_request_shop_url && (
              <a href={r.pro_request_shop_url} target="_blank" rel="noopener noreferrer" className="w-fit break-all text-sm text-[#3b5166] underline">
                {r.pro_request_shop_url}
              </a>
            )}
            {r.pro_request_note && <p className="m-0 whitespace-pre-line text-sm text-[#55503f]">{r.pro_request_note}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              <form action={approvePro.bind(null, locale, r.id)}>
                <PendingButton className={`${button} border-[#3b5166] bg-[#3b5166] text-white`}>
                  {t("proApprove")}
                </PendingButton>
              </form>
              <form action={declinePro.bind(null, locale, r.id)}>
                <PendingButton className={`${button} border-[#d9d3c7] text-[#55503f]`}>{t("proDecline")}</PendingButton>
              </form>
            </div>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-lg font-semibold text-[#2b2a24]">{t("proActiveHeading")}</h2>
        {pros.length === 0 && <p className="text-sm text-[#55503f]">{t("proNoActive")}</p>}
        {pros.map((r) => {
          const ended = r.pro_until ? isPast(r.pro_until) : false;
          return (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e7e2d8] bg-white p-4">
              <div className="flex flex-col gap-0.5">
                <Link href={`/profiles/${r.slug}`} className="font-semibold text-[#2b2a24] underline-offset-2 hover:underline">
                  {r.business_name}
                </Link>
                <span className="text-xs text-[#7a7566]">
                  {[
                    r.pro_since ? t("proSince", { date: formatPlanDate(r.pro_since, locale) }) : null,
                    r.pro_until
                      ? ended
                        ? t("proExpired", { date: formatPlanDate(r.pro_until, locale) })
                        : t("proUntil", { date: formatPlanDate(r.pro_until, locale) })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <ProUntilForm
                  locale={locale}
                  profileId={r.id}
                  defaultDate={untilInputValue(r.pro_until)}
                  labels={{ until: t("proUntilLabel"), save: t("proSave"), saved: t("proSaved") }}
                  buttonClassName={`${button} ${ended ? "border-[#b3261e] text-[#b3261e]" : "border-[#d9d3c7] text-[#55503f]"}`}
                />
                <Link href="/admin/import" className={`${button} border-[#d9d3c7] text-[#55503f]`}>
                  {t("proImportCta")}
                </Link>
                <form action={removePro.bind(null, locale, r.id)}>
                  <PendingButton className={`${button} border-[#d9d3c7] text-[#55503f]`}>{t("proRemove")}</PendingButton>
                </form>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
