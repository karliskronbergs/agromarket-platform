"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getUserEmail } from "@/lib/supabase/admin";
import { sendEmail, emailLayout, emailButton } from "@/lib/email";
import { PRO_FREE_MONTHS, formatPlanDate } from "@/lib/plan";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function monthsFrom(date: Date, months: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + months);
  return d;
}

// Every action re-checks the caller is an admin (the database also refuses
// Pro changes from non-admins, migration 0055).
async function adminContext() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  const { data: adminRow } = await supabase.from("admins").select("user_id").eq("user_id", user.id).maybeSingle();
  if (!adminRow) throw new Error("Not an admin");
  return { supabase, adminId: user.id };
}

async function notifyOwner(profileId: string, subject: string, bodyHtml: string, locale = "lv") {
  const { supabase } = await adminContext();
  const { data: profile } = await supabase.from("profiles").select("user_id").eq("id", profileId).maybeSingle();
  const email = profile ? await getUserEmail(profile.user_id) : null;
  if (!email) return;
  await sendEmail({ to: email, subject, html: emailLayout(locale, bodyHtml) });
}

async function audit(action: string, profileId: string) {
  const { supabase, adminId } = await adminContext();
  await supabase.from("admin_audit_log").insert({
    admin_id: adminId,
    action,
    target_type: "profile",
    target_id: profileId,
  });
}

function refresh(locale: string) {
  revalidatePath(`/${locale}/admin/pro`);
  // Pro shows on public pages (badge, shelves).
  revalidatePath(`/${locale}`, "layout");
}

export async function approvePro(locale: string, profileId: string) {
  const { supabase } = await adminContext();
  const now = new Date();
  const until = monthsFrom(now, PRO_FREE_MONTHS);
  await supabase
    .from("profiles")
    .update({ is_pro: true, pro_since: now.toISOString(), pro_until: until.toISOString() })
    .eq("id", profileId);
  await audit("pro_approved", profileId);

  const { data: profile } = await supabase.from("profiles").select("business_name").eq("id", profileId).maybeSingle();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";
  await notifyOwner(
    profileId,
    "Tavs lauks24.lv profils ir Pro",
    `<p>Sveiks! <strong>${escapeHtml(profile?.business_name ?? "")}</strong> profils tagad ir Pro.</p>
     <p>Pro ir bez maksas līdz ${formatPlanDate(until.toISOString(), "lv")}. Ja Tev ir e-veikals, mēs sazināsimies par produktu importu.</p>
     ${emailButton(`${siteUrl}/lv/dashboard/pro`, "Skatīt Pro")}`,
  );
  refresh(locale);
}

export async function declinePro(locale: string, profileId: string) {
  const { supabase } = await adminContext();
  await supabase.from("profiles").update({ pro_requested_at: null }).eq("id", profileId);
  await audit("pro_declined", profileId);
  await notifyOwner(
    profileId,
    "Par Tavu Pro pieteikumu lauks24.lv",
    `<p>Paldies par interesi par lauks24.lv Pro. Šobrīd pieteikumu nevaram apstiprināt. Ja ir jautājumi, atbildi uz šo e-pastu.</p>`,
  );
  refresh(locale);
}

export type ProUntilState = { saved: boolean; error: string | null };

// Sets the end of a Pro profile's free period to a chosen date (the admin
// list's date field). Returns its outcome so the form can say so.
export async function setProUntil(
  locale: string,
  profileId: string,
  _prev: ProUntilState,
  formData: FormData,
): Promise<ProUntilState> {
  const { supabase } = await adminContext();
  const raw = String(formData.get("until") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return { saved: false, error: "Invalid date" };
  const { error } = await supabase
    .from("profiles")
    .update({ pro_until: new Date(`${raw}T12:00:00Z`).toISOString() })
    .eq("id", profileId);
  if (error) return { saved: false, error: error.message };
  await audit("pro_until_set", profileId);
  refresh(locale);
  return { saved: true, error: null };
}

export async function removePro(locale: string, profileId: string) {
  const { supabase } = await adminContext();
  await supabase.from("profiles").update({ is_pro: false, pro_requested_at: null }).eq("id", profileId);
  await audit("pro_removed", profileId);
  refresh(locale);
}
