import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { ProPill } from "@/components/pro-avatar";
import { FREE_LISTING_CAP, formatPlanDate, getProStatus } from "@/lib/plan";
import { ProApplyForm } from "./apply-form";

export const dynamic = "force-dynamic";

// What Pro gives, and the application (or the current Pro state).
export default async function DashboardProPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations("Dashboard");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  const { data: profile } = await supabase.from("profiles").select("id").eq("user_id", user!.id).maybeSingle();
  if (!profile) redirect(`/${locale}/dashboard/profile`);
  const pro = await getProStatus(supabase, profile.id);

  const features = [
    { title: t("proFeatureDesignTitle"), text: t("proFeatureDesignText") },
    { title: t("proFeatureBadgeTitle"), text: t("proFeatureBadgeText") },
    { title: t("proFeatureUnlimitedTitle"), text: t("proFeatureUnlimitedText", { cap: FREE_LISTING_CAP }) },
    { title: t("proFeatureImportTitle"), text: t("proFeatureImportText") },
    { title: t("proFeatureBuyTitle"), text: t("proFeatureBuyText") },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="m-0 flex items-center gap-2.5 text-2xl font-semibold tracking-[-0.01em] text-ink sm:text-[30px]">
          {t("proTitle")} <ProPill />
        </h1>
        <p className="m-0 max-w-[560px] text-[15px] leading-[1.55] text-muted">{t("proLead")}</p>
      </div>

      <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
        {features.map((f) => (
          <li key={f.title} className="flex gap-3 rounded-2xl border border-line bg-white p-4 sm:p-5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-action-soft text-[13px] font-semibold text-action-ink"
            >
              ✓
            </span>
            <span className="flex flex-col gap-1">
              <span className="text-[15px] font-semibold text-ink">{f.title}</span>
              <span className="text-sm leading-[1.5] text-muted">{f.text}</span>
            </span>
          </li>
        ))}
      </ul>

      {pro.isPro ? (
        <div className="flex flex-col gap-1 rounded-2xl bg-action-soft p-5">
          <div className="text-base font-semibold text-ink">{t("proStatusActive")}</div>
          {pro.until && (
            <div className="text-sm text-action-ink">{t("proActiveUntil", { date: formatPlanDate(pro.until, locale) })}</div>
          )}
        </div>
      ) : pro.requestedAt ? (
        <div className="flex flex-col gap-1 rounded-2xl bg-action-soft p-5">
          <div className="text-base font-semibold text-ink">{t("proStatusPending")}</div>
          <div className="text-sm text-action-ink">{t("proPendingText")}</div>
        </div>
      ) : (
        <ProApplyForm
          locale={locale}
          labels={{
            title: t("proApplyTitle"),
            shopUrl: t("proShopUrlLabel"),
            note: t("proNoteLabel"),
            cta: t("proApplyCta"),
            applying: t("proApplying"),
          }}
        />
      )}
    </div>
  );
}
