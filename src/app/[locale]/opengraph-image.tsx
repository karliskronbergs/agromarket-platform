import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { buildCategoryTree, type CategoryRow } from "@/lib/categories";

// No bundled photo asset exists for the share banner, so this draws one in
// code instead: real logo (from site_settings, same as the header) if set,
// else the text wordmark, plus the homepage headline and top categories.
// Pages with their own photo (listings, profiles with a cover) set their
// own openGraph.images via pageMetadata() and never hit this route.
export const dynamic = "force-dynamic";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "lauks24.lv";

const LEAF_PATH =
  "M 379.048 73.750 C 370.962 95.435, 364.743 108.499, 356.715 120.670 C 340.220 145.677, 316.771 167.691, 288.500 184.710 C 273.553 193.709, 267.121 196.710, 236.604 208.929 C 192.449 226.608, 168.425 239.287, 146.610 256.424 C 107.292 287.311, 85.114 327.770, 80.048 377.856 C 79.471 383.552, 79.039 390.752, 79.086 393.856 C 79.170 399.350, 79.235 399.210, 81.555 388.556 C 90.851 345.877, 110.997 311.103, 139.962 287.741 C 164.632 267.845, 192.481 254.548, 239 240.455 C 250.825 236.873, 267.025 231.679, 275 228.913 C 301.932 219.573, 330.039 204.026, 351.978 186.336 C 367.769 173.603, 388.521 150.937, 396.985 137.179 C 398.786 134.253, 400.586 132.228, 400.986 132.679 C 413.289 146.570, 428.099 180.300, 432.959 205.500 C 444.684 266.298, 426.388 341.973, 389.434 385.534 C 364.935 414.414, 328.022 431.525, 275.258 438.461 C 260.025 440.464, 236.749 441.823, 197.500 443 C 178.800 443.562, 159.482 444.312, 154.570 444.667 L 145.640 445.314 147.737 442.407 C 150.791 438.172, 163.360 425.555, 172.892 417.156 C 188.433 403.461, 199.123 396.005, 262.198 354.867 C 291.946 335.465, 308.901 322.564, 325.938 306.363 C 354.395 279.306, 373.075 249.868, 380.592 220.236 C 383.420 209.089, 383.635 205.673, 381.111 212 C 367.582 245.918, 340.747 276.495, 302 302.144 C 287.899 311.479, 264.200 324.727, 232.500 340.997 C 169.964 373.093, 143.671 390.763, 117.110 418.547 C 101.456 434.921, 92.790 447.639, 78.986 474.500 C 73.898 484.400, 69.143 493.461, 68.419 494.635 C 67.696 495.810, 67.286 496.952, 67.508 497.175 C 67.730 497.397, 79.069 496.119, 92.706 494.335 C 129.376 489.539, 142.507 488.929, 205 489.125 C 265.002 489.313, 277.399 488.671, 305.322 483.934 C 371.580 472.693, 418.687 442.094, 449.164 390.500 C 472.782 350.519, 486.952 297.831, 486.989 249.856 C 487.044 179.779, 459.635 118.357, 408.554 74.086 C 397.061 64.126, 387.783 57, 386.307 57 C 385.750 57, 382.484 64.537, 379.048 73.750";

export default async function Image({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Home" });
  const supabase = await createClient();

  const [{ data: logoSetting }, { data: categories }, [regular, semibold]] = await Promise.all([
    supabase.from("site_settings").select("value").eq("key", "logo_url").maybeSingle(),
    supabase
      .from("categories")
      .select("id, slug, name_lv, name_en, parent_id")
      .order("sort_order")
      .order("name_lv"),
    Promise.all([
      readFile(join(process.cwd(), "assets/fonts/Lexend-400.ttf")),
      readFile(join(process.cwd(), "assets/fonts/Lexend-600.ttf")),
    ]),
  ]);

  const logoUrl = logoSetting?.value ?? null;
  const topCategories = buildCategoryTree<CategoryRow>(categories ?? []).slice(0, 4);

  return new ImageResponse(
    (
      <div
        style={{
          position: "relative",
          width: "100%",
          height: "100%",
          display: "flex",
          background: "linear-gradient(135deg, #3b5166 0%, #2c3e4d 55%, #212e38 100%)",
          fontFamily: "Lexend",
        }}
      >
        <svg
          width="560"
          height="560"
          viewBox="0 0 554 554"
          style={{ position: "absolute", right: -100, bottom: -120, zIndex: 0 }}
        >
          <path d={LEAF_PATH} fill="#ffffff" fillOpacity={0.07} />
        </svg>

        <div
          style={{
            position: "relative",
            zIndex: 1,
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            padding: 72,
          }}
        >
          <div style={{ display: "flex", alignItems: "center" }}>
            {logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- Satori needs a plain <img>, not next/image
              <img src={logoUrl} height={34} style={{ objectFit: "contain" }} alt="" />
            ) : (
              <div style={{ fontSize: 28, fontWeight: 700, color: "#ffffff" }}>lauks24.lv</div>
            )}
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18, maxWidth: 900 }}>
            <div style={{ fontSize: 58, fontWeight: 600, lineHeight: 1.1, letterSpacing: -1, color: "#ffffff" }}>
              {t("title")}
            </div>
            <div style={{ fontSize: 27, fontWeight: 400, color: "#c7d1d9", lineHeight: 1.4 }}>{t("subtitle")}</div>
          </div>

          {topCategories.length > 0 && (
            <div style={{ display: "flex", gap: 12 }}>
              {topCategories.map((c) => (
                <div
                  key={c.id}
                  style={{
                    display: "flex",
                    background: "rgba(255,255,255,0.14)",
                    color: "#ffffff",
                    borderRadius: 999,
                    padding: "10px 22px",
                    fontSize: 22,
                    fontWeight: 400,
                  }}
                >
                  {locale === "lv" ? c.name_lv : c.name_en}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Lexend", data: regular, weight: 400, style: "normal" },
        { name: "Lexend", data: semibold, weight: 600, style: "normal" },
      ],
    },
  );
}
