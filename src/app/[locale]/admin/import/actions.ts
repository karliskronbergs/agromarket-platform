"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { PRO_FREE_MONTHS } from "@/lib/plan";
import { fetchWooProducts, shopOrigin, suggestCategorySlug, toCandidate, type ImportCandidate } from "@/lib/shop-import";

// Imported listings stay live like auto-renewed ones (the daily
// expire-listings cron renews auto_renew listings instead of expiring them).
const LISTING_LIFETIME_DAYS = 21;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export type PreviewRow = ImportCandidate & {
  suggestedCategoryId: string | null;
  skip: boolean;
  existingListingId: string | null;
};

export type PreviewResult = { error: string | null; origin?: string; rows?: PreviewRow[] };
export type ImportResult = {
  error: string | null;
  created?: number;
  updated?: number;
  failed?: { title: string; reason: string }[];
};

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: adminRow } = await supabase.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  return adminRow ? { supabase, user } : null;
}

function sourceKey(origin: string) {
  return new URL(origin).hostname.replace(/^www\./, "");
}

export async function loadShopPreview(shopUrl: string, profileId: string): Promise<PreviewResult> {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "Admins only." };
  const { supabase } = ctx;

  let origin: string;
  try {
    origin = shopOrigin(shopUrl);
  } catch (e) {
    return { error: (e as Error).message };
  }

  let products;
  try {
    products = await fetchWooProducts(origin);
  } catch (e) {
    return { error: (e as Error).message };
  }

  const [{ data: categories }, existing] = await Promise.all([
    supabase.from("categories").select("id, slug"),
    supabase
      .from("listings")
      .select("id, external_id")
      .eq("profile_id", profileId)
      .eq("external_source", sourceKey(origin)),
  ]);
  if (existing.error) {
    return { error: "Database isn't ready for imports yet -- run migration 0050_pro_profiles_and_shop_import.sql first." };
  }
  const idBySlug = new Map((categories ?? []).map((c) => [c.slug, c.id]));
  const existingById = new Map((existing.data ?? []).map((l) => [l.external_id, l.id]));

  const rows: PreviewRow[] = products.map((p) => {
    const c = toCandidate(p);
    const slug = suggestCategorySlug(c.title, c.shopCategory);
    return {
      ...c,
      skip: slug === "skip" || !c.inStock,
      suggestedCategoryId: slug && slug !== "skip" ? (idBySlug.get(slug) ?? null) : null,
      existingListingId: existingById.get(c.externalId) ?? null,
    };
  });
  return { error: null, origin, rows };
}

async function copyImage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  profileId: string,
  externalId: string,
  src: string,
): Promise<string | null> {
  const res = await fetch(src, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) return null;
  const type = res.headers.get("content-type") ?? "";
  if (!type.startsWith("image/")) return null;
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_IMAGE_BYTES) return null;
  const ext = type.includes("png") ? "png" : type.includes("webp") ? "webp" : "jpg";
  // Admin uploads live under the admin's own folder (storage policy: first
  // path segment = uploader's uid), grouped per imported profile.
  const path = `${userId}/import/${profileId}/${externalId}-${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("listing-images").upload(path, buf, { contentType: type });
  if (error) return null;
  return supabase.storage.from("listing-images").getPublicUrl(path).data.publicUrl;
}

// Re-fetches the shop server-side (the browser only sends which products
// and which categories), then creates or updates one listing per product.
export async function runShopImport(
  locale: string,
  shopUrl: string,
  profileId: string,
  selection: { externalId: string; categoryId: string }[],
): Promise<ImportResult> {
  const ctx = await requireAdmin();
  if (!ctx) return { error: "Admins only." };
  const { supabase, user } = ctx;

  const origin = shopOrigin(shopUrl);
  const source = sourceKey(origin);
  const { data: profile } = await supabase.from("profiles").select("id, lat, lng").eq("id", profileId).maybeSingle();
  if (!profile) return { error: "Profile not found." };

  const { data: categories } = await supabase.from("categories").select("id, parent_id");
  const leafIds = new Set(
    (categories ?? []).filter((c) => !(categories ?? []).some((o) => o.parent_id === c.id)).map((c) => c.id),
  );

  let products;
  try {
    products = await fetchWooProducts(origin);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const byId = new Map(products.map((p) => [String(p.id), p]));

  let created = 0;
  let updated = 0;
  const failed: { title: string; reason: string }[] = [];
  const expiresAt = new Date(Date.now() + LISTING_LIFETIME_DAYS * 24 * 60 * 60 * 1000).toISOString();

  for (const pick of selection) {
    const product = byId.get(pick.externalId);
    if (!product) {
      failed.push({ title: pick.externalId, reason: "No longer in the shop." });
      continue;
    }
    const c = toCandidate(product);
    if (!leafIds.has(pick.categoryId)) {
      failed.push({ title: c.title, reason: "Pick a specific subcategory." });
      continue;
    }

    const { data: existing } = await supabase
      .from("listings")
      .select("id, description_edited")
      .eq("profile_id", profile.id)
      .eq("external_source", source)
      .eq("external_id", c.externalId)
      .maybeSingle();

    const fields = {
      title: c.title,
      category_id: pick.categoryId,
      price: c.price,
      price_unit: c.priceUnit,
      price_plus_vat: c.plusVat,
      external_url: c.url,
      auto_renew: true,
      expires_at: expiresAt,
      lat: profile.lat,
      lng: profile.lng,
    };

    let listingId: string;
    if (existing) {
      const { error } = await supabase
        .from("listings")
        .update({ ...fields, ...(existing.description_edited ? {} : { description: c.description }) })
        .eq("id", existing.id);
      if (error) {
        failed.push({ title: c.title, reason: error.message });
        continue;
      }
      listingId = existing.id;
      updated += 1;
    } else {
      const { data: inserted, error } = await supabase
        .from("listings")
        .insert({
          ...fields,
          description: c.description,
          profile_id: profile.id,
          listing_type: "sell",
          status: "active",
          is_paid: false,
          external_source: source,
          external_id: c.externalId,
        })
        .select("id")
        .single();
      if (error || !inserted) {
        failed.push({ title: c.title, reason: error?.message ?? "Insert failed." });
        continue;
      }
      listingId = inserted.id;
      created += 1;
    }

    // Photo only when the listing has none yet -- a re-import doesn't
    // replace photos someone may have changed on lauks24.lv.
    if (c.imageUrl) {
      const { count } = await supabase
        .from("listing_images")
        .select("id", { count: "exact", head: true })
        .eq("listing_id", listingId);
      if (!count) {
        const url = await copyImage(supabase, user.id, profile.id, c.externalId, c.imageUrl).catch(() => null);
        if (url) await supabase.from("listing_images").insert({ listing_id: listingId, url, sort_order: 0 });
        else failed.push({ title: c.title, reason: "Photo couldn't be copied (listing saved without it)." });
      }
    }
  }

  // Shop import is a Pro feature -- importing turns the profile Pro.
  await supabase.from("profiles").update({ is_pro: true }).eq("id", profile.id);
  // First time Pro: start the free period too (separate, error-tolerant
  // update: the date columns come from migration 0055).
  const { data: proDates } = await supabase.from("profiles").select("pro_since").eq("id", profile.id).maybeSingle();
  if (proDates && !proDates.pro_since) {
    const until = new Date();
    until.setMonth(until.getMonth() + PRO_FREE_MONTHS);
    await supabase
      .from("profiles")
      .update({ pro_since: new Date().toISOString(), pro_until: until.toISOString() })
      .eq("id", profile.id);
  }

  await supabase.from("admin_audit_log").insert({
    admin_id: user.id,
    action: "shop_import",
    target_type: "profile",
    target_id: profile.id,
  });

  revalidatePath(`/${locale}/map`, "layout");
  revalidatePath(`/${locale}/sludinajumi`, "layout");
  return { error: null, created, updated, failed };
}
