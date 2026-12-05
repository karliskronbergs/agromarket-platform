import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import { pickMessages } from "@/lib/messages";

// Scopes the client message payload to just what auth forms need -- see
// the root layout's NextIntlClientProvider comment for why this isn't just
// passed down from there.
export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const messages = await getMessages();
  return (
    <NextIntlClientProvider messages={pickMessages(messages, ["Auth"])}>{children}</NextIntlClientProvider>
  );
}
