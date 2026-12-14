import { getTranslations } from "next-intl/server";
import { createPublicClient } from "@/lib/supabase/public";
import { SHARE_SIZE, ShareCard, shareImageResponse, shareLogo, sharePhoto } from "@/lib/share-card";

// The picture Facebook/WhatsApp show for a shared business profile: cover
// photo plus a white stripe with the logo and name, main category, region and how many
// listings it has (see src/lib/share-card.tsx).
// Rendered per request (CDN-cached for a day: SHARE_IMAGE_CACHE in
// src/lib/share-card.tsx). Reads via the cookie-free public client.
export const dynamic = "force-dynamic";
export const size = SHARE_SIZE;
export const contentType = "image/png";
export const alt = "lauks24.lv";

export default async function Image({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const t = await getTranslations({ locale, namespace: "Share" });
  const supabase = createPublicClient();

  const [{ data: profile }, { data: logoSetting }] = await Promise.all([
    supabase.from("profiles").select("id, business_name, region_name, address, avatar_url, cover_url").eq("slug", slug).maybeSingle(),
    supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
  ]);

  const [{ data: categories }, { count }, { data: proRow }] = profile
    ? await Promise.all([
        supabase.from("profile_categories").select("categories(name_lv, name_en)").eq("profile_id", profile.id).limit(1),
        supabase
          .from("listings")
          .select("id", { count: "exact", head: true })
          .eq("profile_id", profile.id)
          .eq("status", "active")
          .gt("expires_at", new Date().toISOString()),
        // Own query: a missing is_pro column mustn't break the image.
        supabase.from("profiles").select("is_pro").eq("id", profile.id).maybeSingle(),
      ])
    : [{ data: null }, { count: 0 }, { data: null }];

  const cat = categories?.[0]?.categories as unknown as { name_lv: string; name_en: string } | null | undefined;
  const [cover, logo] = await Promise.all([sharePhoto(profile?.cover_url), shareLogo(profile?.avatar_url, 230, 110)]);

  return shareImageResponse(
    <ShareCard
      photo={cover}
      siteLogoUrl={logoSetting?.value ?? null}
      chip={proRow?.is_pro ? { text: "Pro", tone: "pro" } : null}
      eyebrow={cat ? (locale === "lv" ? cat.name_lv : cat.name_en) : null}
      stripe={{ logo, name: profile?.business_name ?? "lauks24.lv", size: "large" }}
      lines={[profile?.region_name ?? profile?.address ?? "", count ? t("listingsCount", { count }) : ""]}
    />,
  );
}
