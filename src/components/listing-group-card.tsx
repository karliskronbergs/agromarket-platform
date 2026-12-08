import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { ProAvatar, ProPill, VerifiedPill } from "@/components/pro-avatar";

// One seller's shelf (e.g. 24 "Zālāju maisījumi pļaušanai") shown as a
// single card in listing grids: catalog, home page. Built by
// describeGroup() in src/lib/catalog-units.ts.
export type GroupCardData = {
  id: string;
  href: string; // the seller's profile, opened on that shelf
  title: string; // the shelf's category
  priceText: string; // "no €2.75/kg +PVN"
  images: string[]; // up to 3
  count: number;
  offersText: string; // "24 piedāvājumi"
  seeAllText: string; // "Skatīt visus 24 →"
  sellerName: string;
  sellerAvatar: string | null;
  isPro: boolean;
  verified?: boolean;
};

// A photo collage over two offset sheets reads as "several"; the link opens
// that shelf on the seller's profile.
export function ListingGroupCard({
  g,
  className = "",
  imageHeight = "h-[150px]",
}: {
  g: GroupCardData;
  className?: string;
  imageHeight?: string;
}) {
  const [main, second, third] = g.images;
  return (
    <div className={`relative isolate mb-2.5 flex ${className}`}>
      <div aria-hidden className="absolute inset-x-6 -bottom-2.5 top-4 -z-10 rounded-2xl border border-line bg-white" />
      <div aria-hidden className="absolute inset-x-3 -bottom-[5px] top-2 -z-10 rounded-2xl border border-line bg-white" />
      <Link
        href={g.href}
        className="flex w-full flex-col overflow-hidden rounded-2xl border border-line bg-white text-left transition hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)]"
      >
        <div className={`grid ${imageHeight} grid-cols-[1.4fr_1fr] grid-rows-2 gap-0.5 bg-white`}>
          <div className="relative row-span-2 bg-subtle">
            {main && <Image src={main} alt="" fill sizes="180px" className="object-cover" />}
          </div>
          <div className="relative bg-subtle">
            {second && <Image src={second} alt="" fill sizes="120px" className="object-cover" />}
          </div>
          <div className="relative bg-subtle">
            {third && <Image src={third} alt="" fill sizes="120px" className="object-cover" />}
            {/* The rest of the group behind the third photo; a group of 3
                has nothing behind it, so no "+1". */}
            {g.count > 3 && (
              <span className="absolute inset-0 grid place-items-center bg-ink/55 text-[15px] font-semibold text-white">
                +{g.count - 2}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3.5">
          <div className="line-clamp-2 text-[15px] font-medium leading-snug text-ink">{g.title}</div>
          <div className="text-[13px] font-semibold text-action-ink">{g.offersText}</div>
          <div className="text-base font-semibold text-ink">{g.priceText}</div>
          <div className="mt-auto flex min-w-0 items-center gap-2 pt-2 text-[13px] text-ink">
            {g.sellerAvatar && (
              <ProAvatar
                src={g.sellerAvatar}
                alt=""
                fallback={null}
                sizes="24px"
                pro={false}
                className="h-6 w-6"
                faceClassName="border border-line"
              />
            )}
            <span className="truncate">{g.sellerName}</span>
            {g.isPro ? <ProPill /> : g.verified && <VerifiedPill />}
          </div>
          <div className="text-[13px] font-semibold text-action">{g.seeAllText}</div>
        </div>
      </Link>
    </div>
  );
}
