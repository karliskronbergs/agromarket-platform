import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

// A layout's redirect() commits before the page component even starts
// rendering, so it can still rewrite the response to a clean, instant 307.
// Doing this same check in page.tsx instead works, but by the time it runs
// the root layout's header has already started streaming (it does its own
// async auth/logo lookups), so the response status is already locked in at
// 200 -- Next then falls back to a client-side NEXT_REDIRECT digest plus a
// 1s <meta refresh>, a visible stall before landing on /auth/login. See
// dashboard/layout.tsx for the same reasoning applied to that section.
export default async function ReportTargetLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string; type: string; id: string }>;
}) {
  const { locale, type, id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(`/${locale}/auth/login?next=${encodeURIComponent(`/${locale}/report/${type}/${id}`)}`);

  return children;
}
