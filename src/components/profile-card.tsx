import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { IconCheck, IconShield } from "@/components/icons";

export type ProfileCardData = {
  id: string;
  href: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  verified?: boolean;
  adminBadge?: boolean;
};

// Business card used by the catalog (/sludinajumi) and the region pages
// (/uznemumi/[region]).
export function ProfileCard({ p }: { p: ProfileCardData }) {
  return (
    <Link
      href={p.href}
      className="flex items-center gap-3 rounded-2xl border border-[#e3e6e8] bg-white p-3.5 transition hover:border-[#3f6e4a] hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
    >
      <div className={`relative h-12 w-12 flex-shrink-0 overflow-hidden rounded-full ${p.imageUrl ? "bg-white" : "bg-[#e4eaf0]"}`}>
        {p.imageUrl ? (
          <Image src={p.imageUrl} alt={p.title} fill sizes="48px" className="object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-[#3b5166]">
            {p.title.slice(0, 1).toUpperCase()}
          </div>
        )}
        {p.adminBadge && <IconShield className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full bg-white text-red-600" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[15px] font-semibold text-[#1d2329]">{p.title}</span>
          {p.verified && <IconCheck className="h-[15px] w-[15px] flex-shrink-0 text-[#3f6e4a]" />}
        </div>
        {p.subtitle && <div className="truncate text-[13px] text-[#5d6670]">{p.subtitle}</div>}
      </div>
    </Link>
  );
}
