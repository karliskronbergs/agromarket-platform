import { notFound, redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/server";
import { ThreadView } from "./thread-view";

export const dynamic = "force-dynamic";

export default async function ConversationPage({
  params,
}: {
  params: Promise<{ locale: string; id: string }>;
}) {
  const { locale, id } = await params;
  const t = await getTranslations("Messages");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  // The layout redirects too, but Next renders this page in parallel with it,
  // so without this the user!.id below throws first for logged-out visitors.
  if (!user) redirect(`/${locale}/auth/login`);

  const { data: conversation } = await supabase
    .from("conversations")
    .select("id, participant_one, participant_two")
    .eq("id", id)
    .maybeSingle();

  if (!conversation) notFound();

  const otherId =
    conversation.participant_one === user!.id
      ? conversation.participant_two
      : conversation.participant_one;

  const { data: otherProfile } = await supabase
    .from("profiles")
    .select("business_name, slug")
    .eq("user_id", otherId)
    .maybeSingle();

  const { data: messages } = await supabase
    .from("messages")
    .select("id, sender_id, body, created_at")
    .eq("conversation_id", id)
    .order("created_at", { ascending: true });

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Link href="/dashboard/messages" className="text-sm text-[#5d6670] hover:text-[#3f6e4a]">
          &larr; {t("inbox")}
        </Link>
        <h1 className="m-0 mt-1 text-xl font-semibold tracking-[-0.01em] text-[#1d2329]">
          {otherProfile?.business_name ?? t("unknownUser")}
        </h1>
      </div>
      <ThreadView
        locale={locale}
        conversationId={id}
        currentUserId={user!.id}
        initialMessages={messages ?? []}
        placeholder={t("placeholder")}
        send={t("send")}
      />
    </div>
  );
}
