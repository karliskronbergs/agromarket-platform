import { getTranslations } from "next-intl/server";
import { createPublicClient } from "@/lib/supabase/public";
import { priceUnitSuffix } from "@/lib/format";
import { SHARE_SIZE, ShareCard, shareImageResponse, shareLogo, sharePhoto } from "@/lib/share-card";

// The picture Facebook/WhatsApp show for a shared listing: its photo plus
// title, price, place and seller (see src/lib/share-card.tsx).
// Rendered per request (CDN-cached for a day: SHARE_IMAGE_CACHE in
// src/lib/share-card.tsx). Reads via the cookie-free public client.
export const dynamic = "force-dynamic";
export const size = SHARE_SIZE;
export const contentType = "image/png";
export const alt = "lauks24.lv";

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export default async function Image({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "Listing" });
  const supabase = createPublicClient();

  const [{ data: listing }, { data: images }, { data: logoSetting }] = await Promise.all([
    supabase
      .from("listings")
      .select(
        "title, listing_type, price, price_unit, price_plus_vat, categories(name_lv, name_en), profiles(business_name, region_name, address, avatar_url)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("listing_images").select("url").eq("listing_id", id).order("sort_order").limit(1),
    supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
  ]);

  const category = one(listing?.categories ?? null);
  const profile = one(listing?.profiles ?? null);
  const [photo, avatar] = await Promise.all([sharePhoto(images?.[0]?.url), shareLogo(profile?.avatar_url, 170, 72)]);
  const isSell = listing?.listing_type !== "buy";
  const unit = `${priceUnitSuffix(listing?.price_unit ?? null, locale)}${listing?.price_plus_vat ? ` ${t("plusVat")}` : ""}`.trim();

  return shareImageResponse(
    <ShareCard
      photo={photo}
      siteLogoUrl={logoSetting?.value ?? null}
      chip={listing ? { text: isSell ? t("sell") : t("buy"), tone: isSell ? "sell" : "buy" } : null}
      eyebrow={category ? (locale === "lv" ? category.name_lv : category.name_en) : null}
      title={listing?.title ?? "lauks24.lv"}
      price={listing ? (listing.price != null ? `€${listing.price}` : t("priceOnRequest")) : null}
      priceNote={listing?.price != null ? unit : null}
      stripe={{
        logo: avatar,
        name: profile?.business_name ?? "",
        sub: profile?.region_name ?? profile?.address ?? null,
        size: "small",
      }}
    />,
  );
}
