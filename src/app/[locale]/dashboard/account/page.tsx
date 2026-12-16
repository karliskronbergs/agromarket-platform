import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { requestVerification, deleteProfile } from "../profile/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { SignOutButton } from "./sign-out-button";
import { NewsletterForm } from "./newsletter-form";

export default async function AccountPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("Dashboard");
  const tAuth = await getTranslations("Auth");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // The layout redirects too, but Next renders this page in parallel with it,
  // so without this the user!.id below throws first for logged-out visitors.
  if (!user) redirect(`/${locale}/auth/login`);

  const { data: profile } = await supabase
    .from("profiles")
    .select("verified, verification_requested_at")
    .eq("user_id", user!.id)
    .maybeSingle();

  const verified = !!profile?.verified;
  const pending = !!profile?.verification_requested_at;
  const boundRequestVerification = requestVerification.bind(null, locale);
  const boundDeleteProfile = deleteProfile.bind(null, locale);

  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-2xl font-semibold tracking-[-0.01em] text-ink sm:text-[30px]">
        {t("accountTitle")}
      </h1>

      <div className="overflow-hidden rounded-2xl border border-line bg-white">
        <div className="border-b border-line-soft p-5 sm:p-6">
          <div className="mb-0.5 text-[15px] font-semibold text-ink">{t("accountEmail")}</div>
          <div className="text-sm text-muted">{user!.email}</div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line-soft p-5 sm:p-6">
          <div>
            <div className="mb-0.5 text-[15px] font-semibold text-ink">{t("accountPassword")}</div>
            <div className="text-sm text-muted">••••••••</div>
          </div>
          <Link
            href="/auth/forgot-password"
            className="rounded-md border border-line-strong px-3.5 py-2 text-sm font-medium text-ink transition hover:border-action"
          >
            {t("accountChangePassword")}
          </Link>
        </div>
        <NewsletterForm
          locale={locale}
          initial={user!.user_metadata?.newsletter_consent === true}
          labels={{
            title: t("accountNewsletter"),
            checkbox: tAuth("newsletterConsent"),
            save: t("accountNewsletterSave"),
            saved: t("accountNewsletterSaved"),
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
          <div className="min-w-[220px] flex-1">
            <div className="mb-0.5 text-[15px] font-semibold text-ink">{t("accountVerification")}</div>
            <div className="text-sm leading-[1.5] text-muted">
              {verified ? t("accountVerifiedStatus") : pending ? t("accountPendingStatus") : t("accountUnverifiedStatus")}
            </div>
          </div>
          {!verified && !pending && (
            <form action={boundRequestVerification}>
              <button
                type="submit"
                className="rounded-md border border-action px-3.5 py-2 text-sm font-semibold text-action-ink transition hover:bg-action-soft"
              >
                {t("requestVerification")}
              </button>
            </form>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-danger-line bg-white p-5 sm:p-6">
        <div className="min-w-[220px] flex-1">
          <div className="mb-0.5 text-[15px] font-semibold text-danger">{t("deleteProfileHeading")}</div>
          <div className="text-sm leading-[1.5] text-muted">{t("deleteProfileText")}</div>
        </div>
        <ConfirmButton
          action={boundDeleteProfile}
          title={t("deleteProfileTitle")}
          text={t("deleteProfileText")}
          cta={t("deleteProfileCta")}
          cancelLabel={t("modalCancel")}
          triggerClassName="flex-shrink-0 rounded-md border border-[#e3b5b0] bg-white px-3.5 py-2 text-sm font-semibold text-danger transition hover:bg-danger-soft"
          triggerLabel={t("deleteProfileHeading")}
        />
      </div>

      <SignOutButton locale={locale} label={t("signOut")} />
    </div>
  );
}
