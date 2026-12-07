import { Resend } from "resend";

const FROM_ADDRESS = process.env.EMAIL_FROM ?? "lauks24.lv <noreply@lauks24.lv>";
export const ADMIN_NOTIFICATION_EMAIL = process.env.ADMIN_NOTIFICATION_EMAIL ?? "info@lauks24.lv";

let client: Resend | null = null;
function getClient(): Resend | null {
  if (!process.env.RESEND_API_KEY) return null;
  if (!client) client = new Resend(process.env.RESEND_API_KEY);
  return client;
}

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string | string[];
  subject: string;
  html: string;
}): Promise<void> {
  // EMAIL_SUPPRESS (comma-separated addresses): accounts being set up on a
  // business's behalf before handover get no emails from the app. Remove
  // the address from the env var at handover.
  const suppressed = new Set(
    (process.env.EMAIL_SUPPRESS ?? "")
      .split(",")
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean),
  );
  const all = Array.isArray(to) ? to : [to];
  const recipients = all.filter((a) => !suppressed.has(a.trim().toLowerCase()));
  if (recipients.length < all.length) {
    console.info(`[email] suppressed "${subject}" to ${all.filter((a) => !recipients.includes(a)).join(", ")}`);
  }
  if (recipients.length === 0) return;

  const resend = getClient();
  if (!resend) {
    // Not configured yet -- log instead of failing the calling action, so
    // the rest of the app keeps working before RESEND_API_KEY is set.
    console.warn(`[email] RESEND_API_KEY not set, skipping email "${subject}" to ${recipients.join(", ")}`);
    return;
  }

  try {
    await resend.emails.send({ from: FROM_ADDRESS, to: recipients, subject, html });
  } catch (err) {
    console.error(`[email] failed to send "${subject}" to ${recipients.join(", ")}`, err);
  }
}

// Same light-grey wordmark the site header shows on its dark blue bar
// (site_settings.logo_url). Hard-coded rather than read per email so the
// Supabase auth templates (scripts/build-auth-emails.mjs) can use it too --
// update both if the logo changes.
const LOGO_URL =
  "https://jvywesvogdsenqdwteww.supabase.co/storage/v1/object/public/site-assets/logo/logo.png?v=1790185979390";

const FONT = "'Lexend','Helvetica Neue',Helvetica,Arial,sans-serif";

const FOOTER: Record<string, string> = {
  lv: "Uzņēmumi, sludinājumi un kontakti — lauksaimniecības profesionāļiem Latvijā.",
  en: "Businesses, listings and contacts — for agriculture professionals in Latvia.",
};

// Mirrors the website: dark blue header with the logo, white rounded card,
// site text colours, green buttons. Tables + inline styles because many
// email clients (Outlook especially) ignore anything more modern.
export function emailLayout(locale: string, bodyHtml: string): string {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.lauks24.lv";
  const home = `${siteUrl}/${locale}`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f5f6f4;padding:32px 12px;font-family:${FONT};">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border:1px solid #e3e6e8;border-radius:18px;overflow:hidden;">
      <tr><td style="background:#3b5166;padding:20px 28px;">
        <a href="${home}" style="text-decoration:none;"><img src="${LOGO_URL}" width="150" height="33" alt="lauks24.lv" style="display:block;border:0;width:150px;height:auto;color:#ffffff;font-size:20px;font-weight:700;"></a>
      </td></tr>
      <tr><td style="padding:32px 28px 30px;color:#1d2329;font-size:15px;line-height:1.6;">
        ${bodyHtml}
      </td></tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
      <tr><td style="padding:18px 28px 0;color:#8a929a;font-size:12px;line-height:1.5;text-align:center;">
        ${FOOTER[locale] ?? FOOTER.lv}<br>
        <a href="${home}" style="color:#5d6670;text-decoration:none;">www.lauks24.lv</a>
      </td></tr>
    </table>
  </td></tr>
</table>`;
}

// Heading style for email bodies, matching the site's h1/h2 weight.
export function emailHeading(text: string): string {
  return `<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:600;letter-spacing:-0.01em;color:#1d2329;">${text}</h1>`;
}

export function emailButton(href: string, label: string): string {
  return `<a href="${href}" style="display:inline-block;margin-top:20px;background:#3f6e4a;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 24px;border-radius:10px;">${label}</a>`;
}
