import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { priceUnitSuffix } from "@/lib/format";
import { SHARE_SIZE, ShareCard, shareFonts, sharePhoto } from "@/lib/share-card";

// The picture Facebook/WhatsApp show for a shared listing: its photo plus
// title, price, place and seller (see src/lib/share-card.tsx).
export const dynamic = "force-dynamic";
export const size = SHARE_SIZE;
export const contentType = "image/png";
export const alt = "lauks24.lv";

const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export default async function Image({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  const t = await getTranslations({ locale, namespace: "Listing" });
  const supabase = await createClient();

  const [{ data: listing }, { data: images }, { data: logoSetting }, fonts] = await Promise.all([
    supabase
      .from("listings")
      .select(
        "title, listing_type, price, price_unit, price_plus_vat, categories(name_lv, name_en), profiles(business_name, region_name, address, avatar_url)",
      )
      .eq("id", id)
      .maybeSingle(),
    supabase.from("listing_images").select("url").eq("listing_id", id).order("sort_order").limit(1),
    supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
    shareFonts(),
  ]);

  const category = one(listing?.categories ?? null);
  const profile = one(listing?.profiles ?? null);
  const [photo, avatar] = await Promise.all([sharePhoto(images?.[0]?.url), sharePhoto(profile?.avatar_url)]);
  const isSell = listing?.listing_type !== "buy";
  const unit = `${priceUnitSuffix(listing?.price_unit ?? null, locale)}${listing?.price_plus_vat ? ` ${t("plusVat")}` : ""}`.trim();

  return new ImageResponse(
    (
      <ShareCard
        photo={photo}
        logoUrl={logoSetting?.value ?? null}
        chip={listing ? { text: isSell ? t("sell") : t("buy"), tone: isSell ? "sell" : "buy" } : null}
        eyebrow={category ? (locale === "lv" ? category.name_lv : category.name_en) : null}
        title={listing?.title ?? "lauks24.lv"}
        price={listing ? (listing.price != null ? `€${listing.price}` : t("priceOnRequest")) : null}
        priceNote={listing?.price != null ? unit : null}
        avatar={avatar}
        lines={[profile?.business_name ?? "", profile?.region_name ?? profile?.address ?? ""]}
      />
    ),
    { ...size, fonts },
  );
}
