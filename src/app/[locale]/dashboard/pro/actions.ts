"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { getAdminEmails } from "@/lib/supabase/admin";
import { sendEmail, emailLayout, emailButton, ADMIN_NOTIFICATION_EMAIL } from "@/lib/email";

export type ProApplyState = { error: string | null };

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// A business applies for Pro from /dashboard/pro: the request is stored on
// its profile and the admins get an email; /admin/pro approves it.
export async function applyForPro(locale: string, _prev: ProApplyState, formData: FormData): Promise<ProApplyState> {
  const t = await getTranslations({ locale, namespace: "Dashboard" });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, business_name, slug")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!profile) return { error: t("proNeedsProfile") };

  const shopUrl = String(formData.get("shopUrl") ?? "").trim().slice(0, 300);
  const note = String(formData.get("note") ?? "").trim().slice(0, 1000);
  if (shopUrl) {
    try {
      const url = new URL(shopUrl);
      if (url.protocol !== "https:" && url.protocol !== "http:") return { error: t("proInvalidUrl") };
    } catch {
      return { error: t("proInvalidUrl") };
    }
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      pro_requested_at: new Date().toISOString(),
      pro_request_shop_url: shopUrl || null,
      pro_request_note: note || null,
    })
    .eq("id", profile.id);
  if (error) return { error: t("proApplyError") };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";
  const adminEmails = await getAdminEmails();
  await sendEmail({
    to: adminEmails.length > 0 ? adminEmails : ADMIN_NOTIFICATION_EMAIL,
    subject: `Pro pieteikums: ${profile.business_name}`,
    html: emailLayout(
      "lv",
      `<p><strong>${escapeHtml(profile.business_name)}</strong> piesakās Pro.</p>
       ${shopUrl ? `<p>Mājaslapa: ${escapeHtml(shopUrl)}</p>` : ""}
       ${note ? `<p>Piezīme: ${escapeHtml(note)}</p>` : ""}
       ${emailButton(`${siteUrl}/lv/admin/pro`, "Skatīt pieteikumus")}`,
    ),
  });

  revalidatePath(`/${locale}/dashboard/pro`);
  revalidatePath(`/${locale}/dashboard`);
  return { error: null };
}
