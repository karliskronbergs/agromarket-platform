import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { pickMessages } from "@/lib/messages";

// Scopes the client message payload to just what the report form needs --
// see the root layout's NextIntlClientProvider comment for why. The login
// check lives in [type]/[id]/layout.tsx instead (it needs those params,
// which this outer layout doesn't receive).
export default async function ReportLayout({ children }: { children: React.ReactNode }) {
  const messages = await getMessages();
  return (
    <NextIntlClientProvider messages={pickMessages(messages, ["Report"])}>{children}</NextIntlClientProvider>
  );
}
