import { getTranslations } from "next-intl/server";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "@/app/[locale]/auth/actions";
import { MobileNavMenu } from "@/components/mobile-nav-menu";
import { SiteNavLinks } from "@/components/site-nav-links";
import { CategoryBar, type CategoryBarNode } from "@/components/category-bar";
import { buildCategoryTree, categoryMapPath, type CategoryNode, type CategoryRow } from "@/lib/categories";
import { getCategoriesCached, getLogoUrlCached, getMapPointsCached } from "@/lib/cached-data";
import { ExitIntentPopup } from "@/components/exit-intent-popup";

function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export async function SiteHeader({ locale }: { locale: string }) {
  const t = await getTranslations("Nav");
  const tLang = await getTranslations("Language");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Logo and categories change rarely: cached across requests (cached-data.ts).
  const [logoUrl, categoryRows] = await Promise.all([getLogoUrlCached(), getCategoriesCached()]);

  // The desktop category bar: three levels, every link into the listings catalog.
  const allCategories: CategoryRow[] = categoryRows;
  const toBarNode = (c: CategoryNode<CategoryRow>, depth: number): CategoryBarNode => ({
    id: c.id,
    name: locale === "lv" ? c.name_lv : c.name_en,
    href: categoryMapPath(allCategories, c.id, "sell", "/sludinajumi") ?? "/sludinajumi",
    children: depth < 3 ? c.children.map((k) => toBarNode(k, depth + 1)) : [],
  });
  const categoryBarRoots = buildCategoryTree(allCategories).map((c) => toBarNode(c, 1));

  const boundSignOut = signOut.bind(null, locale);

  let unreadCount = 0;
  let businessName: string | null = null;
  let avatarUrl: string | null = null;
  if (user) {
    const [{ data: convos }, { data: profile }] = await Promise.all([
      supabase
        .from("conversations")
        .select("id")
        .or(`participant_one.eq.${user.id},participant_two.eq.${user.id}`),
      supabase.from("profiles").select("business_name, avatar_url").eq("user_id", user.id).maybeSingle(),
    ]);
    businessName = profile?.business_name ?? null;
    avatarUrl = profile?.avatar_url ?? null;

    const conversationIds = (convos ?? []).map((c) => c.id);
    if (conversationIds.length > 0) {
      const { count } = await supabase
        .from("messages")
        .select("id", { count: "exact", head: true })
        .in("conversation_id", conversationIds)
        .neq("sender_id", user.id)
        .is("read_at", null);
      unreadCount = count ?? 0;
    }
  }

  const navItemClass = "rounded-full px-3 py-2 text-[15px] font-medium text-white transition hover:bg-white/[0.12]";

  const navLinks = <SiteNavLinks mapLabel={t("map")} catalogLabel={t("catalog")} />;

  const langLinks = routing.locales.map((l) => (
    <Link
      key={l}
      href="/"
      locale={l}
      className={`px-1.5 py-1 text-sm ${
        l === locale
          ? "border-b-2 border-white font-semibold text-white"
          : "text-white/75 transition hover:text-white"
      }`}
    >
      {tLang(l)}
    </Link>
  ));

  const mobileLangLinks = routing.locales.map((l) => (
    <Link
      key={l}
      href="/"
      locale={l}
      className={`px-2 py-[5px] ${l === locale ? "bg-white text-brand" : "text-white"}`}
    >
      {l.toUpperCase()}
    </Link>
  ));

  // Logged-out visitors about to leave get the sign-up popup. It sits beside
  // the header, not in it: the header's backdrop-filter would trap its
  // full-screen overlay inside the header bar.
  let exitPopup: React.ReactNode = null;
  if (!user) {
    const tHome = await getTranslations("Home");
    exitPopup = (
      <ExitIntentPopup
        title={tHome("ctaTitle")}
        cta={tHome("ctaFree")}
        yourFarm={tHome("ctaYourFarm")}
        closeLabel={tHome("popupClose")}
        points={await getMapPointsCached()}
      />
    );
  }

  return (
    <>
    <header className="sticky top-0 z-[2000] bg-[rgba(59,81,102,.95)] shadow-[0_1px_0_rgba(20,26,32,.08)] backdrop-blur-[20px] backdrop-saturate-[1.8]">
      {/* Mobile row */}
      <div className="flex h-14 items-center gap-2.5 px-4 sm:hidden">
        <Link href="/" className="flex flex-shrink-0 items-center">
          {logoUrl ? (
            <Image src={logoUrl} alt="lauks24.lv" width={120} height={26} className="h-[26px] w-auto" priority />
          ) : (
            <span className="font-sans text-base font-bold text-white">lauks24.lv</span>
          )}
        </Link>
        <div className="flex-1" />
        <div className="flex flex-shrink-0 items-center overflow-hidden rounded-lg border border-white/30 text-[13px] font-semibold">
          {mobileLangLinks}
        </div>
        <MobileNavMenu
          loggedIn={!!user}
          unreadCount={unreadCount}
          signOutAction={boundSignOut}
          labels={{
            map: t("map"),
            catalog: t("catalog"),
            signIn: t("signIn"),
            createProfile: t("createProfile"),
            messages: t("messages"),
            myProfile: t("myProfile"),
            signOut: t("signOut"),
            menu: t("menu"),
          }}
        />
      </div>

      {/* Desktop row */}
      <div className="mx-auto hidden min-h-11 max-w-[1328px] flex-wrap items-center gap-5 px-4 py-2.5 sm:flex sm:px-6">
        <Link href="/" className="flex items-center">
          {logoUrl ? (
            <Image
              src={logoUrl}
              alt="lauks24.lv"
              width={140}
              height={30}
              className="h-[30px] w-auto"
              priority
            />
          ) : (
            <span className="font-sans text-lg font-bold text-white">lauks24.lv</span>
          )}
        </Link>

        <nav className="flex flex-1 items-center gap-1">{navLinks}</nav>

        <div className="flex items-center gap-1.5 text-sm">{langLinks}</div>

        {user ? (
          <div className="flex items-center gap-2">
            <Link href="/dashboard/messages" className={`relative inline-block ${navItemClass}`}>
              {t("messages")}
              {unreadCount > 0 && (
                <span className="absolute -right-1.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 9 ? "9+" : unreadCount}
                </span>
              )}
            </Link>
            <Link
              href="/dashboard"
              className="flex items-center gap-2 rounded-full bg-white/12 py-[5px] pl-[5px] pr-3 transition hover:bg-white/20"
            >
              <span className="relative flex h-[30px] w-[30px] flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-white text-xs font-semibold text-brand">
                {avatarUrl ? (
                  <Image src={avatarUrl} alt="" fill sizes="30px" className="object-cover" />
                ) : businessName ? (
                  initialsFor(businessName)
                ) : (
                  "?"
                )}
              </span>
              <span className="text-sm font-medium text-white">{t("myProfile")}</span>
            </Link>
            <form action={boundSignOut}>
              <button type="submit" className={`cursor-pointer ${navItemClass}`}>
                {t("signOut")}
              </button>
            </form>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link href="/auth/login" className={navItemClass}>
              {t("signIn")}
            </Link>
            <Link
              href="/auth/sign-up"
              className="rounded-md bg-white px-4 py-2.5 text-[15px] font-semibold text-action transition hover:bg-action-soft"
            >
              {t("createProfile")}
            </Link>
          </div>
        )}
      </div>

      <CategoryBar roots={categoryBarRoots} labels={{ nav: t("categories"), all: t.raw("categoriesAll") }} />
    </header>
    {exitPopup}
    </>
  );
}
