import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProfileForm } from "./profile-form";
import { getLocationModes } from "@/lib/location-privacy";

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  const { locale } = await params;
  const { notice } = await searchParams;
  const t = await getTranslations("Profile");
  const td = await getTranslations("Dashboard");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // The layout redirects too, but Next renders this page in parallel with it,
  // so without this the user!.id below throws first for logged-out visitors.
  if (!user) redirect(`/${locale}/auth/login`);

  const [{ data: categories }, { data: attributes }, { data: profile }] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name_lv, name_en, parent_id")
      .order("sort_order")
      .order("name_lv"),
    supabase.from("attributes").select("id, icon, name_lv, name_en").order("sort_order"),
    supabase
      .from("profiles")
      .select(
        "id, business_name, description, website, address, country, avatar_url, cover_url, lat, lng, slug",
      )
      .eq("user_id", user!.id)
      .maybeSingle(),
  ]);

  // phone/contact_email live in profile_contacts now, not profiles -- see
  // 0047_contact_reveal.sql for why (RLS can scope "owner only" there,
  // which a column-level grant on profiles itself couldn't).
  const { data: contact } = profile
    ? await supabase.from("profile_contacts").select("phone, contact_email").eq("profile_id", profile.id).maybeSingle()
    : { data: null };

  // "Atrašanās vieta kartē" (migration 0056), in separate queries so a
  // database without the migration yet still shows the rest of the form.
  const { error: modeErr } = await supabase.from("profiles").select("location_mode").limit(1);
  const locationModeSupported = !modeErr;
  const locationMode = profile ? ((await getLocationModes(supabase, [profile.id])).get(profile.id) ?? "exact") : "exact";
  // approx/hidden: the public address is only the municipality; the full one
  // the business typed is kept owner-only in profile_contacts.
  let fullAddress = profile?.address ?? "";
  if (profile && locationMode !== "exact") {
    const { data: c } = await supabase
      .from("profile_contacts")
      .select("street_address")
      .eq("profile_id", profile.id)
      .maybeSingle();
    fullAddress = c?.street_address ?? fullAddress;
  }

  let selectedCategoryIds: string[] = [];
  let selectedAttributeIds: string[] = [];
  if (profile) {
    const [{ data: profileCategories }, { data: profileAttributes }] = await Promise.all([
      supabase.from("profile_categories").select("category_id").eq("profile_id", profile.id),
      supabase.from("profile_attribute_links").select("attribute_id").eq("profile_id", profile.id),
    ]);
    selectedCategoryIds = (profileCategories ?? []).map((pc) => pc.category_id);
    selectedAttributeIds = (profileAttributes ?? []).map((pa) => pa.attribute_id);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="m-0 mb-1 text-2xl font-semibold tracking-[-0.01em] text-ink sm:text-[30px]">
            {profile ? t("editTitle") : t("createTitle")}
          </h1>
          {profile && <div className="text-[15px] leading-[1.45] text-muted">{t("addressHint")}</div>}
        </div>
        {profile && (
          <Link href={`/profiles/${profile.slug}`} className="text-sm font-medium text-action">
            {td("viewPublicProfileCta")}
          </Link>
        )}
      </div>
      {profile && locationMode !== "hidden" && (profile.lat == null || profile.lng == null) && (
        <div
          role="status"
          className={`mt-3 rounded-xl border px-4 py-3.5 text-[14px] leading-[1.5] text-ink ${
            notice === "noLocation" ? "border-accent bg-accent-soft" : "border-line bg-subtle"
          }`}
        >
          <div className="font-semibold">{t("notOnMapTitle")}</div>
          <div className="mt-1 text-muted">{t("notOnMapText", { address: fullAddress })}</div>
        </div>
      )}
      <div className="mt-2.5">
        <ProfileForm
          locale={locale}
          categories={categories ?? []}
          selectedCategoryIds={selectedCategoryIds}
          attributes={attributes ?? []}
          selectedAttributeIds={selectedAttributeIds}
          lat={profile?.lat ?? null}
          lng={profile?.lng ?? null}
          locationMode={locationMode}
          locationModeSupported={locationModeSupported}
          initial={
            profile
              ? {
                  businessName: profile.business_name ?? "",
                  description: profile.description ?? "",
                  phone: contact?.phone ?? "",
                  contactEmail: contact?.contact_email ?? "",
                  website: profile.website ?? "",
                  address: fullAddress,
                  country: profile.country ?? "LV",
                  avatarUrl: profile.avatar_url ?? "",
                  coverUrl: profile.cover_url ?? "",
                }
              : undefined
          }
        />
      </div>
    </div>
  );
}
