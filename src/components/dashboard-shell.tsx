"use client";

import { usePathname } from "next/navigation";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { signOut } from "@/app/[locale]/auth/actions";

type NavId = "overview" | "listings" | "profile" | "pro" | "account";

export function DashboardShell({
  locale,
  name,
  email,
  avatarUrl,
  listingsCount,
  signOutLabel,
  newListingLabel,
  nav,
  children,
}: {
  locale: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  listingsCount: number;
  signOutLabel: string;
  newListingLabel: string;
  nav: { id: NavId; label: string; href: string }[];
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "";
  const segments = pathname.split("/").filter(Boolean);
  // segments[0] is the locale, segments[1] is "dashboard", segments[2] (if any) is the sub-section.
  const section = segments[2];
  const active: NavId =
    section === "listings"
      ? "listings"
      : section === "profile"
        ? "profile"
        : section === "pro"
          ? "pro"
          : section === "account"
            ? "account"
            : "overview";

  const initials = (name || "?").slice(0, 1).toUpperCase();
  const boundSignOut = signOut.bind(null, locale);

  return (
    <>
      {/* Mobile: sticky horizontally-scrolling pill sub-nav */}
      <div className="sticky top-14 z-40 flex gap-1.5 overflow-x-auto border-b border-line bg-white px-3 py-2.5 [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden">
        {nav.map((n) => {
          const on = n.id === active;
          return (
            <Link
              key={n.id}
              href={n.href}
              className={`flex-shrink-0 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition ${
                on ? "bg-action text-white" : "bg-subtle text-ink"
              }`}
            >
              {n.label}
            </Link>
          );
        })}
      </div>

      <div className="mx-auto flex w-full max-w-[1200px] flex-1 items-start gap-8 px-4 pb-[104px] pt-4 sm:px-6 sm:pb-[72px] sm:pt-8">
        {/* Desktop sidebar */}
        <aside className="sticky top-[calc(6rem_+_var(--cat-bar))] hidden w-[232px] flex-shrink-0 flex-col gap-1 sm:flex">
          <div className="flex items-center gap-3 px-2 pb-[18px]">
            <div className={`relative h-11 w-11 flex-shrink-0 overflow-hidden rounded-full ${avatarUrl ? "bg-white" : "bg-avatar"}`}>
              {avatarUrl ? (
                <Image src={avatarUrl} alt="" fill sizes="44px" className="object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center font-semibold text-brand">
                  {initials}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold text-ink">{name}</div>
              <div className="truncate text-xs text-muted">{email}</div>
            </div>
          </div>

          {nav.map((n) => {
            const on = n.id === active;
            return (
              <Link
                key={n.id}
                href={n.href}
                className={`flex items-center justify-between rounded-md px-3.5 py-[11px] text-[15px] font-medium transition hover:bg-white ${
                  on ? "bg-white text-ink shadow-[0_1px_3px_rgba(29,35,41,0.08)]" : "text-[#4a535b]"
                }`}
              >
                <span>{n.label}</span>
                {n.id === "listings" && <span className="text-[13px] text-muted">{listingsCount}</span>}
              </Link>
            );
          })}

          <div className="mx-2 my-3 h-px bg-line" />

          <form action={boundSignOut}>
            <button
              type="submit"
              className="w-full rounded-md px-3.5 py-[11px] text-left text-[15px] font-medium text-muted transition hover:bg-white"
            >
              {signOutLabel}
            </button>
          </form>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col gap-5">{children}</main>
      </div>

      {(active === "overview" || active === "listings") && (
        <Link
          href="/dashboard/listings/new"
          aria-label={newListingLabel}
          className="fixed bottom-6 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-action text-2xl font-semibold text-white shadow-[0_8px_20px_rgba(20,26,32,0.25)] transition active:scale-[0.94] sm:hidden"
        >
          +
        </Link>
      )}
    </>
  );
}
