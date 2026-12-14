import { Link } from "@/i18n/navigation";
import { HomeMapPreview } from "@/components/home-map-preview";

// Home page sign-up banner (design: "Sign-up banner options" canvas, option
// A): copy + metal button on the left; on the right the same muted Leaflet
// map as the hero preview, framed on the whole of Latvia, with the real
// business pins and "your farm" pinned (selected) with its name card. About
// 2/3 of the page width on desktop; on phones the map sits under the text.
export function SignupBanner({
  title,
  body,
  cta,
  yourFarm,
  points,
}: {
  title: string;
  body: string;
  cta: string;
  yourFarm: string;
  points: { lat: number; lng: number }[];
}) {
  return (
    <div className="grid overflow-hidden rounded-[20px] border border-line bg-[#f6f7f8] sm:grid-cols-2 sm:rounded-[24px]">
      <div className="flex flex-col justify-center gap-3.5 p-6 sm:gap-4 sm:p-10">
        <h2 className="m-0 text-balance text-[22px] font-semibold leading-[1.2] tracking-[-0.015em] text-ink sm:text-[28px] sm:leading-[1.15]">
          {title}
        </h2>
        <p className="m-0 text-sm leading-[1.55] text-muted sm:text-[15px]">{body}</p>
        <div className="mt-1">
          <Link
            href="/auth/sign-up"
            className="btn-metal inline-flex h-[46px] items-center rounded-md px-[22px] text-[15px] font-normal text-white/95"
          >
            {cta}
          </Link>
        </div>
      </div>

      {/* Decoration only: no interaction, hidden from screen readers. */}
      <div aria-hidden="true" className="relative isolate h-[220px] overflow-hidden bg-map-bg sm:h-auto sm:min-h-[280px]">
        <HomeMapPreview points={points} wholeLatvia yourFarmLabel={yourFarm} />
      </div>
    </div>
  );
}
