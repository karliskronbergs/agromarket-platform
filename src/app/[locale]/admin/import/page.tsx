import { getTranslations } from "next-intl/server";
import { createClient } from "@/lib/supabase/server";
import { buildCategoryTree, flattenCategoryTree, type CategoryRow } from "@/lib/categories";
import { ImportTool } from "./import-tool";

export const dynamic = "force-dynamic";
// Importing copies one photo per product; a 70-product shop takes a while.
export const maxDuration = 300;

export default async function AdminImportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations("Admin");
  const supabase = await createClient();

  const [{ data: profiles }, { data: categories }] = await Promise.all([
    supabase.from("profiles").select("id, business_name, slug").order("business_name"),
    supabase.from("categories").select("id, slug, name_lv, name_en, parent_id").order("sort_order").order("name_lv"),
  ]);

  // Listings need a leaf category; label each with its full path so the
  // picker reads "Sēklas un graudi › Zālāju sēklas › Stiebrzāles".
  const flat = flattenCategoryTree(buildCategoryTree<CategoryRow>(categories ?? []));
  const nameOf = (c: CategoryRow) => (locale === "lv" ? c.name_lv : c.name_en);
  const path: string[] = [];
  const leafOptions: { id: string; label: string }[] = [];
  for (const { node, depth } of flat) {
    path[depth] = nameOf(node);
    path.length = depth + 1;
    if (node.children.length === 0) leafOptions.push({ id: node.id, label: path.join(" › ") });
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="m-0 text-lg font-semibold text-[#2b2a24]">{t("importTitle")}</h2>
        <p className="m-0 mt-1 text-sm text-[#55503f]">{t("importIntro")}</p>
      </div>
      <ImportTool
        locale={locale}
        profiles={(profiles ?? []).map((p) => ({ id: p.id, name: p.business_name }))}
        categories={leafOptions}
      />
    </div>
  );
}
