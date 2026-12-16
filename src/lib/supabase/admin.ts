import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Service-role client for server-only privileged lookups (e.g. resolving a
// user's login email by id for transactional notifications). Never import
// this from a client component or expose it to the browser.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceRoleKey) return null;

  return createSupabaseClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function getUserEmail(userId: string): Promise<string | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.auth.admin.getUserById(userId);
  if (error || !data.user) return null;
  return data.user.email ?? null;
}

export type NewsletterSubscriber = { email: string; locale: string; consentAt: string | null; createdAt: string };

// Every account that agreed to receive news by email (sign-up checkbox or
// the Konts page), read page by page. Admin-only: callers must check.
export async function getNewsletterSubscribers(): Promise<NewsletterSubscriber[]> {
  const admin = createAdminClient();
  if (!admin) return [];
  const out: NewsletterSubscriber[] = [];
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users) {
      const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
      if (meta.newsletter_consent === true && u.email) {
        out.push({
          email: u.email,
          locale: typeof meta.locale === "string" ? meta.locale : "lv",
          consentAt: typeof meta.newsletter_consent_at === "string" ? meta.newsletter_consent_at : null,
          createdAt: u.created_at,
        });
      }
    }
    if (data.users.length < 1000) break;
  }
  return out.sort((a, b) => (b.consentAt ?? "").localeCompare(a.consentAt ?? ""));
}

// Real login emails for every account in the admins table, so admin
// notifications land in an inbox someone actually checks instead of a
// hardcoded address. Falls back to ADMIN_NOTIFICATION_EMAIL only if no
// admin email could be resolved (e.g. service role not configured yet).
export async function getAdminEmails(): Promise<string[]> {
  const admin = createAdminClient();
  if (!admin) return [];

  const { data: adminRows } = await admin.from("admins").select("user_id");
  if (!adminRows || adminRows.length === 0) return [];

  const emails = await Promise.all(adminRows.map((row) => getUserEmail(row.user_id)));
  return emails.filter((e): e is string => !!e);
}
