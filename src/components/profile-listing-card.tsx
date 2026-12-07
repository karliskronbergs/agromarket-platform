import Image from "next/image";
import { Link } from "@/i18n/navigation";

export type ProfileListingCardData = {
  id: string;
  title: string;
  imageUrl: string | null;
  isSell: boolean;
  reservation: boolean;
  price: string | null; // "€15.9", null = price on request
  priceSuffix: string; // "/kg +PVN"
  date: string; // "pirms 3 dienām"
};

export type ProfileListingCardLabels = { sell: string; buy: string; reservation: string; priceOnRequest: string };

const STRIPE_BG = {
  backgroundImage: "repeating-linear-gradient(135deg, #eceee9 0px, #eceee9 10px, #e4e7e1 10px, #e4e7e1 20px)",
};

// A listing card on a profile page -- the plain grid and the Pro shelves
// both use it. Display strings are computed on the server (dates, prices)
// so client rendering can't disagree with the server HTML.
export function ProfileListingCard({
  l,
  labels,
  className = "",
}: {
  l: ProfileListingCardData;
  labels: ProfileListingCardLabels;
  className?: string;
}) {
  return (
    <Link
      href={`/listings/${l.id}`}
      className={`flex flex-col overflow-hidden rounded-2xl border border-line bg-white transition hover:shadow-[0_8px_20px_rgba(29,35,41,0.08)] ${className}`}
    >
      <div style={STRIPE_BG} className="relative h-[140px]">
        {l.imageUrl && <Image src={l.imageUrl} alt={l.title} fill sizes="260px" className="object-cover" />}
        <span
          className={`absolute left-2.5 top-2.5 rounded-full px-2.5 py-[3px] text-xs font-semibold ${
            l.isSell ? "bg-action-soft-strong text-action-ink" : "bg-accent-soft text-accent"
          }`}
        >
          {l.isSell ? labels.sell : labels.buy}
        </span>
        {l.isSell && l.reservation && (
          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-accent px-2.5 py-[3px] text-xs font-semibold text-white">
            {labels.reservation}
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3.5">
        <div className="line-clamp-2 text-[15px] font-medium text-ink">{l.title}</div>
        <div className="mt-auto text-base font-semibold text-ink">
          {l.price ?? labels.priceOnRequest}
          {l.price && l.priceSuffix && <span className="ml-1 text-xs font-normal text-muted">{l.priceSuffix}</span>}
        </div>
        <div className="text-xs text-muted">{l.date}</div>
      </div>
    </Link>
  );
}
