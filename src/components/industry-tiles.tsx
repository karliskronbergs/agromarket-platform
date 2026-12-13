import type { CSSProperties } from "react";
import { Link } from "@/i18n/navigation";
import { CATEGORY_ICONS } from "@/components/icons";
import { industryColumns } from "@/lib/industry-grid";

// NOT USED right now: the desktop "Pārlūko pēc nozares" tiles that were on the
// home page until the category bar in the header replaced them (2026-12-13).
// Kept so they can come back: render <IndustryTiles> where the home page's
// desktop "Latest listings" section starts, with
//   industries={categoryTree} title={t("browseByIndustry")} allLabel={t("allBusinessesOnMap")}
// (both strings are still in messages/*.json, Home namespace).

type Industry = { id: string; slug: string | null; name_lv: string; name_en: string };

export function IndustryTiles({
  industries,
  locale,
  title,
  allLabel,
}: {
  industries: Industry[];
  locale: string;
  title: string;
  allLabel: string;
}) {
  if (industries.length === 0) return null;
  const cols = industryColumns(industries.length);
  return (
    <section className="mx-auto max-w-[1328px] px-6 pb-6 pt-14">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <h2 className="m-0 text-[28px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
        <Link
          href={{ pathname: "/map", query: { mode: "profiles" } }}
          className="text-[15px] font-medium text-action hover:text-action-ink"
        >
          {allLabel}
        </Link>
      </div>
      {/* Equal tiles, rows split evenly (industryColumns), a short last
          row centred. Each tile is a size container: when many share a
          row and the tile gets narrow, its icon, text and padding shrink. */}
      <div
        className="flex flex-wrap justify-center gap-4 [--c:3] md:[--c:var(--c-md)] lg:[--c:var(--c-lg)] xl:[--c:var(--c-xl)]"
        style={{ "--c-md": cols.md, "--c-lg": cols.lg, "--c-xl": cols.xl } as CSSProperties}
      >
        {industries.map((c) => {
          const CategoryIcon = CATEGORY_ICONS[c.slug ?? ""];
          return (
            <Link
              key={c.id}
              href={`/map/profiles/${c.slug}`}
              style={{ flexBasis: "calc((100% - (var(--c) - 1) * 1rem) / var(--c))" }}
              className="group @container min-w-0 shrink-0 grow-0 rounded-[18px] border border-line bg-white transition hover:-translate-y-0.5 hover:border-action hover:shadow-[0_10px_24px_rgba(29,35,41,0.08)] motion-reduce:hover:translate-y-0"
            >
              {/* Size steps are measured: the longest word, "Lauksaimniecības",
                  is 144px wide at 16px, 135 at 15px, 126 at 14px, 117 at 13px. */}
              <span className="flex h-full flex-col items-center gap-4 px-5 py-7 text-center @max-[187px]:gap-3.5 @max-[187px]:px-2 @max-[152px]:py-6">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-action-soft text-action transition group-hover:bg-action group-hover:text-white @max-[187px]:h-14 @max-[187px]:w-14 @max-[152px]:h-[52px] @max-[152px]:w-[52px]">
                  {CategoryIcon && (
                    <CategoryIcon className="h-[30px] w-[30px] @max-[187px]:h-[26px] @max-[187px]:w-[26px] @max-[152px]:h-6 @max-[152px]:w-6" />
                  )}
                </span>
                <span className="text-base font-semibold leading-[1.3] text-ink [overflow-wrap:anywhere] @max-[187px]:text-[15px] @max-[152px]:text-sm @max-[142px]:text-[13px]">
                  {locale === "lv" ? c.name_lv : c.name_en}
                </span>
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
