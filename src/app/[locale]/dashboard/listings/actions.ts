"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, emailLayout, emailButton, ADMIN_NOTIFICATION_EMAIL } from "@/lib/email";
import { getAdminEmails } from "@/lib/supabase/admin";
import { getTranslations } from "next-intl/server";
import { FREE_LISTING_CAP, canAddLiveListing, isListingLimitError } from "@/lib/plan";

export type ListingState = { error: string | null };

const listingSchema = z.object({
  listingType: z.enum(["sell", "buy"]),
  title: z.string().min(2, "Title is required.").max(160),
  description: z.string().max(4000).optional(),
  categoryId: z.string().uuid("Pick a category."),
  price: z.string().optional(),
  priceUnit: z.enum(["kg", "t", "bale"]).optional(),
  breed: z.string().optional(),
  ageMonths: z.string().optional(),
  quantity: z.string().optional(),
  condition: z.enum(["new", "used"]).optional(),
  manufacturer: z.string().max(120).optional(),
  model: z.string().max(120).optional(),
});

async function getOwnProfile(userId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("id, lat, lng, is_pro")
    .eq("user_id", userId)
    .maybeSingle();
  return data;
}

async function limitMessage(locale: string) {
  const t = await getTranslations({ locale, namespace: "Dashboard" });
  return `${t("limitTitle")}. ${t("limitText", { cap: FREE_LISTING_CAP })}`;
}

export async function saveListing(
  locale: string,
  listingId: string | null,
  _prevState: ListingState,
  formData: FormData,
): Promise<ListingState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  const profile = await getOwnProfile(user.id);
  if (!profile) redirect(`/${locale}/dashboard/profile`);

  const parsed = listingSchema.safeParse({
    listingType: formData.get("listingType"),
    title: formData.get("title"),
    description: formData.get("description") || undefined,
    categoryId: formData.get("categoryId"),
    price: formData.get("price") || undefined,
    priceUnit: formData.get("priceUnit") || undefined,
    breed: formData.get("breed") || undefined,
    ageMonths: formData.get("ageMonths") || undefined,
    quantity: formData.get("quantity") || undefined,
    condition: formData.get("condition") || undefined,
    manufacturer: formData.get("manufacturer") || undefined,
    model: formData.get("model") || undefined,
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const price = parsed.data.price ? Number(parsed.data.price) : null;
  if (parsed.data.price && Number.isNaN(price)) {
    return { error: "Price must be a number." };
  }

  const ageMonths = parsed.data.ageMonths ? Number(parsed.data.ageMonths) : null;
  if (parsed.data.ageMonths && Number.isNaN(ageMonths)) {
    return { error: "Age must be a number." };
  }

  const quantity = parsed.data.quantity ? Number(parsed.data.quantity) : null;
  if (parsed.data.quantity && Number.isNaN(quantity)) {
    return { error: "Quantity must be a number." };
  }

  const { count: childCount } = await supabase
    .from("categories")
    .select("id", { count: "exact", head: true })
    .eq("parent_id", parsed.data.categoryId);
  if (childCount && childCount > 0) {
    return { error: "Pick a specific subcategory, not a main category." };
  }

  // Free profiles: at most FREE_LISTING_CAP live listings (the database
  // enforces the same, migration 0055).
  if (!listingId && !(await canAddLiveListing(supabase, profile))) {
    return { error: await limitMessage(locale) };
  }

  const payload = {
    profile_id: profile.id,
    listing_type: parsed.data.listingType,
    title: parsed.data.title,
    description: parsed.data.description ?? null,
    category_id: parsed.data.categoryId,
    price,
    price_unit: parsed.data.priceUnit ?? null,
    price_plus_vat: formData.get("plusVat") === "on",
    breed: parsed.data.breed ?? null,
    age_months: ageMonths,
    quantity,
    condition: parsed.data.condition ?? null,
    manufacturer: parsed.data.manufacturer ?? null,
    model: parsed.data.model ?? null,
    organic_certified: formData.get("organicCertified") === "on",
    availability:
      parsed.data.listingType === "sell" && formData.get("availability") === "reservation"
        ? "reservation"
        : "immediate",
    lat: profile.lat,
    lng: profile.lng,
  };

  // An imported listing (from a shop) whose description is edited here
  // keeps that text: the next shop sync must not overwrite it. Separate,
  // error-tolerant query -- the import columns come from migration 0050.
  let descriptionEdited = false;
  if (listingId) {
    const { data: before } = await supabase
      .from("listings")
      .select("description, external_id")
      .eq("id", listingId)
      .maybeSingle();
    descriptionEdited = !!before?.external_id && (before.description ?? null) !== payload.description;
  }

  const { data: listing, error } = listingId
    ? await supabase
        .from("listings")
        .update(payload)
        .eq("id", listingId)
        .select("id, status, expires_at")
        .single()
    : await supabase
        .from("listings")
        .insert({ ...payload, status: "pending", is_paid: false })
        .select("id, status, expires_at")
        .single();

  if (isListingLimitError(error)) {
    return { error: await limitMessage(locale) };
  }
  if (error || !listing) {
    return { error: error?.message ?? "Could not save listing." };
  }

  if (descriptionEdited) {
    await supabase.from("listings").update({ description_edited: true }).eq("id", listing.id);
  }

  const removeIds = formData.getAll("removeImageIds").map(String);
  if (removeIds.length > 0) {
    await supabase.from("listing_images").delete().in("id", removeIds);
  }

  const images = formData.getAll("images") as File[];
  const newImages = images.filter((f) => f && f.size > 0);
  if (newImages.length > 0) {
    const { data: existingImages } = await supabase
      .from("listing_images")
      .select("sort_order")
      .eq("listing_id", listing.id)
      .order("sort_order", { ascending: false })
      .limit(1);
    let nextOrder = (existingImages?.[0]?.sort_order ?? -1) + 1;

    for (const file of newImages) {
      const ext = file.name.split(".").pop() || "jpg";
      const path = `${user.id}/${listing.id}-${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage
        .from("listing-images")
        .upload(path, file);
      if (!upErr) {
        const url = supabase.storage.from("listing-images").getPublicUrl(path).data.publicUrl;
        await supabase
          .from("listing_images")
          .insert({ listing_id: listing.id, url, sort_order: nextOrder });
        nextOrder += 1;
      }
    }
  }

  revalidatePath(`/${locale}/dashboard/listings`);
  revalidatePath(`/${locale}/map`);

  if (!listingId) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lauks24.lv";
    const adminEmails = await getAdminEmails();
    await sendEmail({
      to: adminEmails.length > 0 ? adminEmails : ADMIN_NOTIFICATION_EMAIL,
      subject: `Jauns sludinājums gaida apstiprinājumu: ${parsed.data.title}`,
      html: emailLayout(
        locale,
        `<p>Jauns sludinājums iesniegts un gaida apstiprinājumu: <strong>${parsed.data.title}</strong>.</p>
         ${emailButton(`${siteUrl}/${locale}/admin/listings`, "Skatīt sludinājumus")}`,
      ),
    });

    // Brand-new listings start out pending admin approval, so the public
    // page would 404 immediately -- send the seller to their listings
    // list instead, where the pending status is visible.
    redirect(`/${locale}/dashboard/listings?toast=listingPublished`);
  }

  // Only active, not-yet-expired listings have a public page -- status
  // alone isn't enough to tell: an expired listing is still "active" in
  // the DB (expiry is a query-time expires_at comparison, not a status),
  // and the public page 404s on it. An edited listing that's
  // pending/removed/expired sends the seller back to their list instead.
  const stillLive = listing.status === "active" && new Date(listing.expires_at) > new Date();
  if (stillLive) {
    redirect(`/${locale}/listings/${listing.id}`);
  }
  redirect(`/${locale}/dashboard/listings?toast=listingSaved`);
}

// No redirect: this is called directly (not via a <form action>) from the
// dashboard listings list, which deletes the row immediately and offers a
// client-side "Atsaukt" undo window before ever calling this -- by the time
// it runs, the deletion is final and there's nothing left to navigate to.
export async function deleteListing(locale: string, listingId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  await supabase.from("listings").delete().eq("id", listingId);

  revalidatePath(`/${locale}/dashboard/listings`);
}

const LISTING_LIFETIME_DAYS = 21;

export async function reactivateListing(locale: string, listingId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  // Showing a hidden/expired listing again makes it live: free profiles
  // only while under the cap.
  const profile = await getOwnProfile(user.id);
  if (profile && !(await canAddLiveListing(supabase, profile))) {
    redirect(`/${locale}/dashboard/listings?toast=listingLimit`);
  }

  const expiresAt = new Date(Date.now() + LISTING_LIFETIME_DAYS * 24 * 60 * 60 * 1000);
  const { error } = await supabase
    .from("listings")
    .update({ expires_at: expiresAt.toISOString() })
    .eq("id", listingId);
  if (isListingLimitError(error)) {
    redirect(`/${locale}/dashboard/listings?toast=listingLimit`);
  }
  // Separate, error-tolerant: hidden_at comes from migration 0055.
  await supabase.from("listings").update({ hidden_at: null }).eq("id", listingId);

  revalidatePath(`/${locale}/dashboard/listings`);
  redirect(`/${locale}/dashboard/listings?toast=listingShown`);
}

export async function setAutoRenew(locale: string, listingId: string, enabled: boolean) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  await supabase.from("listings").update({ auto_renew: enabled }).eq("id", listingId);

  revalidatePath(`/${locale}/dashboard/listings`);
}

// Hides a listing from public view without deleting it, by moving its
// expiry into the past -- reuses the exact same active-but-expired
// mechanism reactivateListing already undoes, instead of adding a new
// status value.
export async function hideListing(locale: string, listingId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  await supabase
    .from("listings")
    .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
    .eq("id", listingId);
  // Marks it as hidden by the owner, so the public "no longer active" page
  // (listings/[id]) never shows it. Separate, error-tolerant: migration 0055.
  await supabase.from("listings").update({ hidden_at: new Date().toISOString() }).eq("id", listingId);

  revalidatePath(`/${locale}/dashboard/listings`);
  redirect(`/${locale}/dashboard/listings?toast=listingHidden`);
}
