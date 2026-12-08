import { Link } from "@/i18n/navigation";
import { IconShield } from "@/components/icons";
import { ProAvatar, ProPill, VerifiedPill } from "@/components/pro-avatar";

export type ProfileCardData = {
  id: string;
  href: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  verified?: boolean;
  adminBadge?: boolean;
  pro?: boolean;
};

// Business card used by the catalog (/sludinajumi) and the region pages
// (/uznemumi/[region]).
export function ProfileCard({ p }: { p: ProfileCardData }) {
  return (
    <Link
      href={p.href}
      className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 transition hover:border-action hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
    >
      <ProAvatar
        src={p.imageUrl}
        alt={p.title}
        fallback={<span className="text-sm">{p.title.slice(0, 1).toUpperCase()}</span>}
        sizes="48px"
        pro={false}
        className="h-12 w-12"
      >
        {!p.pro && p.adminBadge && <IconShield className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-white text-red-600" />}
      </ProAvatar>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold text-ink">{p.title}</span>
          {p.pro ? (
            <ProPill />
          ) : (
            <>
              {p.verified && <VerifiedPill />}
            </>
          )}
        </div>
        {p.subtitle && <div className="truncate text-[13px] text-muted">{p.subtitle}</div>}
      </div>
    </Link>
  );
}
