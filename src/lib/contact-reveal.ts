"use server";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type RevealResult =
  | { status: "ok"; phone: string | null; email: string | null }
  | { status: "rate_limited" }
  | { status: "error" };

// No login required (ss.lv style) -- bot defense is the per-IP rate limit
// in reveal_profile_contact() instead of an account wall. ip_hash reuses
// the service-role key as a salt rather than adding a new env var just for
// this -- it's already a long, secret, server-only value.
export async function revealProfileContact(profileId: string): Promise<RevealResult> {
  const headerList = await headers();
  const ip = headerList.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const ipHash = createHash("sha256").update(`${ip}:${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ""}`).digest("hex");

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("reveal_profile_contact", {
    p_profile_id: profileId,
    p_ip_hash: ipHash,
  });

  if (error) {
    if (error.message.includes("rate_limited")) return { status: "rate_limited" };
    return { status: "error" };
  }

  const row = data?.[0];
  return { status: "ok", phone: row?.phone ?? null, email: row?.contact_email ?? null };
}
