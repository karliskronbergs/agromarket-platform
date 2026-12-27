"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, emailLayout, emailButton, ADMIN_NOTIFICATION_EMAIL } from "@/lib/email";
import { getAdminEmails } from "@/lib/supabase/admin";

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

const signUpSchema = credentialsSchema
  .extend({
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords don't match.",
    path: ["confirmPassword"],
  });

export type AuthState = { error: string | null; success?: boolean };

// `next` comes from a URL query param (attacker-controllable), so it must be
// a same-site relative path, never an absolute/protocol-relative URL --
// otherwise this becomes an open redirect (e.g. ?next=https://evil.com or
// ?next=//evil.com). Backslashes are refused too: browsers read "/\evil.com"
// as "//evil.com".
function isSafeNextPath(next: string | null): next is string {
  return !!next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\");
}

export async function signUp(
  locale: string,
  _prevState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = signUpSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    const passwordsMismatch = parsed.error.issues.some((i) => i.path[0] === "confirmPassword");
    return {
      error: passwordsMismatch
        ? "Passwords don't match."
        : "Please enter a valid email and a password of at least 8 characters.",
    };
  }

  const headersList = await headers();
  const origin = headersList.get("origin") ?? `https://${headersList.get("host")}`;
  const captchaToken = (formData.get("cf-turnstile-response") as string) || undefined;

  // "Piekrītu saņemt jaunumus savā e-pastā" (optional, unticked by default).
  const newsletter = formData.get("newsletter") === "yes";

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${origin}/${locale}/auth/confirmed`,
      captchaToken,
      // locale: read by the Supabase auth email templates (supabase/templates/)
      // to pick Latvian or English -- users without it get Latvian.
      // newsletter_consent(_at): the sign-up choice and when it was made, the
      // record needed to email news to this person (GDPR).
      data: {
        locale,
        newsletter_consent: newsletter,
        newsletter_consent_at: newsletter ? new Date().toISOString() : null,
      },
    },
  });

  if (error) {
    return { error: error.message };
  }

  // Tell the admins about every new account, not only once a business
  // profile is created (dashboard/profile/actions.ts) -- an account that
  // never gets as far as a profile was otherwise invisible outside
  // Supabase. Supabase answers a sign-up for an already-registered email
  // with a user that has no identities (it doesn't reveal the email
  // exists), so skip those.
  if (data.user && (data.user.identities?.length ?? 0) > 0) {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";
    const adminEmails = await getAdminEmails();
    await sendEmail({
      to: adminEmails.length > 0 ? adminEmails : ADMIN_NOTIFICATION_EMAIL,
      subject: `Jauns konts: ${parsed.data.email}`,
      html: emailLayout(
        "lv",
        `<p>Reģistrējies jauns lietotājs: <strong>${escapeHtml(parsed.data.email)}</strong> (${locale === "en" ? "angliski" : "latviski"}).</p>
         <p>Piekrīt saņemt jaunumus: ${newsletter ? "jā" : "nē"}.</p>
         <p>Kad lietotājs izveidos uzņēmuma profilu, saņemsi vēl vienu e-pastu.</p>
         ${emailButton(`${siteUrl}/lv/admin/profiles`, "Atvērt administrēšanu")}`,
      ),
    });
  }

  return { error: null, success: true };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export async function login(
  locale: string,
  next: string | null,
  _prevState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) {
    return { error: "Please enter a valid email and password." };
  }

  const captchaToken = (formData.get("cf-turnstile-response") as string) || undefined;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    ...parsed.data,
    options: { captchaToken },
  });

  if (error) {
    return { error: error.message };
  }

  redirect(isSafeNextPath(next) ? next : `/${locale}/dashboard`);
}

export async function signOut(locale: string) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/${locale}`);
}

const emailSchema = z.object({ email: z.string().email() });

export async function requestPasswordReset(
  locale: string,
  _prevState: AuthState,
  formData: FormData,
): Promise<AuthState> {
  const parsed = emailSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) {
    return { error: "Please enter a valid email." };
  }

  const headersList = await headers();
  const origin = headersList.get("origin") ?? `https://${headersList.get("host")}`;

  const captchaToken = (formData.get("cf-turnstile-response") as string) || undefined;

  const supabase = await createClient();
  // Report success whether or not the account exists, so this form can't
  // be used to enumerate registered emails -- but a captcha rejection says
  // nothing about the account, and swallowing it would tell the user an
  // email was sent when nothing was.
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/${locale}/auth/reset-password`,
    captchaToken,
  });
  if (error?.code === "captcha_failed") {
    return { error: error.message };
  }

  return { error: null, success: true };
}
