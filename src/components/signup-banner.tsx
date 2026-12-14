import { Link } from "@/i18n/navigation";

// Home page sign-up banner (design: "Sign-up banner options" canvas, option
// A): copy + metal button on the left, a little drawn map on the right with
// "your farm" pinned on it. The map is decoration only (aria-hidden), built
// from plain shapes so it costs nothing to load. About 2/3 of the page width
// on desktop; on phones the map sits under the text.
export function SignupBanner({
  title,
  body,
  cta,
  yourFarm,
}: {
  title: string;
  body: string;
  cta: string;
  yourFarm: string;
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

      <div aria-hidden="true" className="relative h-[170px] overflow-hidden bg-[#e7ebe4] sm:h-auto sm:min-h-[280px]">
        {/* water, roads, fields */}
        <div className="absolute inset-x-0 top-0 h-[34%] bg-[#cfdbe0]" />
        <div className="absolute left-[6%] top-[62%] h-[3px] w-[120%] -rotate-[8deg] bg-[#f3efe6]" />
        <div className="absolute left-[52%] top-[10%] h-[120%] w-[3px] rotate-[14deg] bg-[#f3efe6]" />
        <div className="absolute left-[10%] top-[44%] h-[26%] w-[30%] rounded-[40%_55%_45%_50%] bg-[#d5dfcf]" />
        <div className="absolute left-[64%] top-[66%] h-[28%] w-[32%] rounded-[55%_40%_50%_45%] bg-[#d5dfcf]" />
        {/* other businesses */}
        <span className="absolute left-[16%] top-[74%] h-4 w-4 rounded-full border-[3px] border-white bg-pin shadow-[0_2px_6px_rgba(29,35,41,0.3)]" />
        <span className="absolute left-[78%] top-[42%] h-4 w-4 rounded-full border-[3px] border-white bg-pin shadow-[0_2px_6px_rgba(29,35,41,0.3)]" />
        <span className="absolute left-[88%] top-[82%] h-4 w-4 rounded-full border-[3px] border-white bg-pin shadow-[0_2px_6px_rgba(29,35,41,0.3)]" />
        {/* you, selected */}
        <span className="map-pin map-pin--selected absolute left-[50%] top-[62%] -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute left-1/2 top-[30%] flex -translate-x-1/2 -translate-y-1/2 items-center gap-2.5 whitespace-nowrap rounded-[14px] bg-white py-2.5 pl-2.5 pr-3.5 shadow-[0_10px_28px_rgba(29,35,41,0.16)]">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-action-soft text-[13px] font-semibold text-action-ink">
            {yourFarm
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join("")
              .toUpperCase()}
          </span>
          <span className="text-sm font-semibold text-ink">{yourFarm}</span>
          <span className="rounded-full bg-verified px-1.5 text-[10px] font-semibold leading-4 text-white">✓</span>
        </div>
      </div>
    </div>
  );
}
