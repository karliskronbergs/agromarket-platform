import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { ListingForm } from "../listing-form";
import { FREE_LISTING_CAP, canAddLiveListing } from "@/lib/plan";

export const dynamic = "force-dynamic";

export default async function NewListingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("Listing");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // The layout redirects too, but Next renders this page in parallel with it,
  // so without this the user!.id below throws first for logged-out visitors.
  if (!user) redirect(`/${locale}/auth/login`);

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, address, is_pro")
    .eq("user_id", user!.id)
    .maybeSingle();

  if (!profile) redirect(`/${locale}/dashboard/profile`);

  // A free profile at its cap: explain, instead of a form that can't save.
  if (!(await canAddLiveListing(supabase, profile))) {
    const tDash = await getTranslations("Dashboard");
    return (
      <div className="flex flex-col gap-1.5">
        <Link href="/dashboard/listings" className="w-fit text-sm font-medium text-action">
          ← {t("myListings")}
        </Link>
        <div className="mt-2 flex flex-col gap-3 rounded-2xl border border-line bg-white p-6">
          <h1 className="m-0 text-xl font-semibold text-ink sm:text-2xl">{tDash("limitTitle")}</h1>
          <p className="m-0 max-w-[560px] text-[15px] leading-[1.55] text-muted">
            {tDash("limitText", { cap: FREE_LISTING_CAP })}
          </p>
          <div className="mt-1 flex flex-wrap gap-2">
            <Link
              href="/dashboard/pro"
              className="btn-metal inline-flex h-11 items-center rounded-md px-5 text-[15px] font-normal text-white/95"
            >
              {tDash("limitProCta")}
            </Link>
            <Link
              href="/dashboard/listings"
              className="inline-flex h-11 items-center rounded-md border border-line-strong px-5 text-[15px] font-medium text-ink transition hover:border-action"
            >
              {tDash("limitBackCta")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { data: categories } = await supabase
    .from("categories")
    .select("id, slug, name_lv, name_en, parent_id")
    .order("sort_order")
    .order("name_lv");

  return (
    <div className="flex flex-col gap-1.5">
      <Link href="/dashboard/listings" className="w-fit text-sm font-medium text-action">
        ← {t("myListings")}
      </Link>
      <h1 className="m-0 mb-2.5 text-2xl font-semibold tracking-[-0.01em] text-ink sm:text-[30px]">
        {t("createTitle")}
      </h1>
      <ListingForm
        locale={locale}
        listingId={null}
        categories={categories ?? []}
        existingImages={[]}
        address={profile.address ?? ""}
      />
    </div>
  );
}
