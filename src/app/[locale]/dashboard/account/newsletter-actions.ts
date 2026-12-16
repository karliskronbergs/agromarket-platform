"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type NewsletterState = { saved: boolean; error: string | null };

// The account's "news by email" choice (first made at sign-up). Stored on
// the auth user with the time it was given, or cleared when withdrawn.
export async function setNewsletterConsent(
  locale: string,
  _prev: NewsletterState,
  formData: FormData,
): Promise<NewsletterState> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login`);

  const consent = formData.get("newsletter") === "yes";
  const { error } = await supabase.auth.updateUser({
    data: {
      newsletter_consent: consent,
      newsletter_consent_at: consent ? new Date().toISOString() : null,
    },
  });
  if (error) return { saved: false, error: error.message };

  revalidatePath(`/${locale}/dashboard/account`);
  return { saved: true, error: null };
}
