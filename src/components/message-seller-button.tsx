import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { startConversation } from "@/app/[locale]/dashboard/messages/actions";

export async function MessageSellerButton({
  locale,
  viewerUserId,
  sellerUserId,
  listingId,
  returnPath,
  compact = false,
}: {
  locale: string;
  viewerUserId: string | null;
  sellerUserId: string;
  listingId?: string;
  // Page to come back to after logging in (without the locale prefix).
  returnPath?: string;
  // Mobile action bar: "Ieej, lai rakstītu ziņu" is too long to share the
  // bar with the price, so use the logged-in label -- tapping it still
  // goes through login first.
  compact?: boolean;
}) {
  const t = await getTranslations("Messages");

  if (viewerUserId === sellerUserId) return null;

  if (!viewerUserId) {
    return (
      <Link
        href={returnPath ? { pathname: "/auth/login", query: { next: `/${locale}${returnPath}` } } : "/auth/login"}
        className={`flex w-full items-center justify-center whitespace-nowrap rounded-[10px] border border-[#d9dee2] py-3.5 text-base font-medium text-[#1d2329] ${compact ? "px-3" : "px-4"}`}
      >
        {compact ? t("messageSeller") : t("loginToMessage")}
      </Link>
    );
  }

  const boundStart = startConversation.bind(null, locale, sellerUserId, listingId ?? null);

  return (
    <form action={boundStart}>
      <button
        type="submit"
        className="flex w-full items-center justify-center rounded-[10px] bg-[#3f6e4a] px-4 py-3.5 text-base font-semibold text-white transition hover:bg-[#355d3e]"
      >
        {t("messageSeller")}
      </button>
    </form>
  );
}
