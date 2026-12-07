import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";

export default async function ConfirmedPage() {
  const t = await getTranslations("Auth");

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border border-line bg-white p-8 text-center">
        <p className="text-ink">{t("emailConfirmed")}</p>
        <Link
          href="/auth/login"
          className="rounded-[10px] bg-action px-6 py-3 text-sm font-semibold text-white transition hover:bg-action-hover"
        >
          {t("signInCta")}
        </Link>
      </div>
    </div>
  );
}
