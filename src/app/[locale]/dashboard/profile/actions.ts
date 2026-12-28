"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, emailLayout, emailButton, ADMIN_NOTIFICATION_EMAIL } from "@/lib/email";
import { getAdminEmails } from "@/lib/supabase/admin";

export type ProfileState = { error: string | null };

const profileSchema = z.object({
  businessName: z.string().trim().min(2).max(120),
  description: z.string().max(2000).optional(),
  phone: z.string().max(40).optional(),
  contactEmail: z.string().max(200).optional(),
  website: z.string().max(200).optional(),
  address: z.string().trim().min(3).max(200),
  country: z.enum(["LV", "LT", "EE"]).default("LV"),
  categoryIds: z.array(z.string().uuid()),
  attributeIds: z.array(z.string().uuid()).optional(),
});

function slugify(input: string) {
  return (
    input
      .toLowerCase()
      .normalize("NFKD")
      .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "profile"
  );
}

type NominatimAddress = {
  municipality?: string;
  city?: string;
  "ISO3166-2-lvl5"?: string;
};

// addressdetails=1 is the only change from the plain lat/lng lookup this
// already was -- same one request, but now also returns a structured region:
// address.municipality for a novads (e.g. "Dobeles novads"), or address.city
// for one of Latvia's handful of independent "valstspilsētas" (Rīga,
// Jelgava, ...) that aren't part of any novads. ISO3166-2-lvl5 is the stable
// region code either way (e.g. "LV-026" / "LV-JEL"), used as the canonical
// identifier since the display name has two different source fields.
async function geocode(address: string) {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&countrycodes=lv&q=${encodeURIComponent(address)}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "lauks24.lv (contact: info@lauks24.lv)" },
    });
    if (!res.ok) return null;
    const results = (await res.json()) as Array<{ lat: string; lon: string; address?: NominatimAddress }>;
    if (!results.length) return null;
    const a = results[0].address;
    return {
      lat: parseFloat(results[0].lat),
      lng: parseFloat(results[0].lon),
      regionName: a?.municipality ?? a?.city ?? null,
      regionCode: a?.["ISO3166-2-lvl5"] ?? null,
    };
  } catch {
    return null;
  }
}

export async function saveProfile(
  locale: string,
  _prevState: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  const parsed = profileSchema.safeParse({
    businessName: formData.get("businessName"),
    description: formData.get("description") || undefined,
    phone: formData.get("phone") || undefined,
    contactEmail: formData.get("contactEmail") || undefined,
    website: formData.get("website") || undefined,
    address: formData.get("address"),
    country: formData.get("country") || undefined,
    categoryIds: formData.getAll("categoryIds").map(String),
    attributeIds: formData.getAll("attributeIds").map(String),
  });

  // Errors are shown to the business as-is, so they come from the messages
  // files (lv/en), not zod's English defaults.
  const t = await getTranslations({ locale, namespace: "Profile" });

  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path[0];
    return {
      error:
        field === "businessName" ? t("errorBusinessName") : field === "address" ? t("errorAddress") : t("errorInvalid"),
    };
  }

  const { data: adminRow } = await supabase
    .from("admins")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  const isAdmin = !!adminRow;

  if (!isAdmin && parsed.data.categoryIds.length === 0) {
    return { error: t("errorCategory") };
  }

  const { data: existing } = await supabase
    .from("profiles")
    .select("id, slug, address, lat, lng, region_name, region_code")
    .eq("user_id", user.id)
    .maybeSingle();

  let nameClashQuery = supabase
    .from("profiles")
    .select("id")
    .ilike("business_name", parsed.data.businessName.trim());
  if (existing?.id) nameClashQuery = nameClashQuery.neq("id", existing.id);
  const { data: nameClash } = await nameClashQuery.maybeSingle();
  if (nameClash) {
    return { error: t("errorNameTaken") };
  }

  let slug = existing?.slug;
  if (!slug) {
    const base = slugify(parsed.data.businessName);
    slug = base;
    let n = 1;
    while (true) {
      const { data: clash } = await supabase
        .from("profiles")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();
      if (!clash) break;
      n += 1;
      slug = `${base}-${n}`;
    }
  }

  // Look the address up again when it changed, and also when the profile
  // still has no map point (the last lookup found nothing, or OpenStreetMap
  // didn't answer) -- otherwise resaving the same address never retries.
  const addressChanged = !existing || existing.address !== parsed.data.address;
  const needsLookup = addressChanged || existing?.lat == null || existing?.lng == null;
  const geo = needsLookup
    ? await geocode(parsed.data.address)
    : { lat: existing?.lat, lng: existing?.lng, regionName: existing?.region_name, regionCode: existing?.region_code };

  const avatarFile = formData.get("avatar") as File | null;
  const coverFile = formData.get("cover") as File | null;
  let avatarUrl: string | undefined;
  let coverUrl: string | undefined;

  if (avatarFile && avatarFile.size > 0) {
    const ext = avatarFile.name.split(".").pop() || "jpg";
    const path = `${user.id}/avatar.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, avatarFile, { upsert: true });
    if (!upErr) {
      const { publicUrl } = supabase.storage.from("avatars").getPublicUrl(path).data;
      avatarUrl = `${publicUrl}?v=${Date.now()}`;
    }
  }

  if (coverFile && coverFile.size > 0) {
    const ext = coverFile.name.split(".").pop() || "jpg";
    const path = `${user.id}/cover.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("covers")
      .upload(path, coverFile, { upsert: true });
    if (!upErr) {
      const { publicUrl } = supabase.storage.from("covers").getPublicUrl(path).data;
      coverUrl = `${publicUrl}?v=${Date.now()}`;
    }
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .upsert(
      {
        ...(existing?.id ? { id: existing.id } : {}),
        user_id: user.id,
        business_name: parsed.data.businessName,
        slug,
        description: parsed.data.description ?? null,
        website: parsed.data.website ?? null,
        address: parsed.data.address,
        country: parsed.data.country,
        lat: geo?.lat ?? null,
        lng: geo?.lng ?? null,
        region_name: geo?.regionName ?? null,
        region_code: geo?.regionCode ?? null,
        ...(avatarUrl ? { avatar_url: avatarUrl } : {}),
        ...(coverUrl ? { cover_url: coverUrl } : {}),
      },
      { onConflict: "user_id" },
    )
    .select("id, slug")
    .single();

  if (error || !profile) {
    if (error?.code === "23505" && error.message.includes("business_name")) {
      return { error: t("errorNameTaken") };
    }
    console.error("[profile] save failed", error);
    return { error: t("errorSave") };
  }

  await supabase.from("profile_contacts").upsert(
    {
      profile_id: profile.id,
      phone: parsed.data.phone ?? null,
      contact_email: parsed.data.contactEmail ?? null,
    },
    { onConflict: "profile_id" },
  );

  await supabase.from("profile_categories").delete().eq("profile_id", profile.id);
  if (parsed.data.categoryIds.length > 0) {
    await supabase.from("profile_categories").insert(
      parsed.data.categoryIds.map((categoryId) => ({
        profile_id: profile.id,
        category_id: categoryId,
      })),
    );
  }

  await supabase.from("profile_attribute_links").delete().eq("profile_id", profile.id);
  if (parsed.data.attributeIds && parsed.data.attributeIds.length > 0) {
    await supabase.from("profile_attribute_links").insert(
      parsed.data.attributeIds.map((attributeId) => ({
        profile_id: profile.id,
        attribute_id: attributeId,
      })),
    );
  }

  const onMap = geo?.lat != null && geo?.lng != null;

  if (!existing) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://lauks24.lv";
    const adminEmails = await getAdminEmails();
    await sendEmail({
      to: adminEmails.length > 0 ? adminEmails : ADMIN_NOTIFICATION_EMAIL,
      subject: `Jauna reģistrācija: ${parsed.data.businessName}`,
      html: emailLayout(
        locale,
        `<p>Reģistrējies jauns profils: <strong>${parsed.data.businessName}</strong>.</p>
         ${onMap ? "" : `<p><strong>Adrese kartē netika atrasta</strong> („${parsed.data.address.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`)}”), tāpēc profils kartē nav redzams.</p>`}
         ${emailButton(`${siteUrl}/${locale}/profiles/${profile.slug}`, "Skatīt profilu")}`,
      ),
    });
  }

  revalidatePath(`/${locale}/dashboard`);
  // Not on the map: stay on the form, which says so and how to fix it,
  // instead of the public page looking as if everything worked.
  redirect(onMap ? `/${locale}/profiles/${profile.slug}` : `/${locale}/dashboard/profile?notice=noLocation`);
}

export async function requestVerification(locale: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  await supabase
    .from("profiles")
    .update({ verification_requested_at: new Date().toISOString() })
    .eq("user_id", user.id);

  revalidatePath(`/${locale}/dashboard`);
}

export async function deleteProfile(locale: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  await supabase.from("profiles").delete().eq("user_id", user.id);

  revalidatePath(`/${locale}/dashboard`);
  redirect(`/${locale}/dashboard`);
}
