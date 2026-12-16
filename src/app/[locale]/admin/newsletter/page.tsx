import { getTranslations } from "next-intl/server";
import { getNewsletterSubscribers } from "@/lib/supabase/admin";
import { NewsletterList } from "./newsletter-list";

export const dynamic = "force-dynamic";

// Everyone who agreed to receive news by email, with when they agreed, and
// a CSV download for the mailing tool. (The admin layout already checks the
// visitor is an admin.)
export default async function AdminNewsletterPage() {
  const t = await getTranslations("Admin");
  const subscribers = await getNewsletterSubscribers();
  return (
    <div className="flex flex-col gap-4">
      <p className="m-0 text-sm text-[#55503f]">{t("newsletterIntro")}</p>
      <NewsletterList subscribers={subscribers} />
    </div>
  );
}
