import type { SupabaseClient } from "@supabase/supabase-js";
import { getSelfAndDescendantIds } from "@/lib/categories";

// Free-text search for the map and the catalog (the hero search box, the
// map's search field), built to find what a person means, for every category
// (present and future: it reads the category names, nothing is hard-coded).
//
// 1. The query is split into words; filler words ("pārdod", "pērku", "ar",
//    "lēti", ...) are dropped.
// 2. Each word is reduced to a stem (Latvian endings cut: "liellopiem" ->
//    "liellop", "traktors" -> "traktor") and diacritics are folded, so word
//    forms and missing garumzīmes still match.
// 3. EVERY word must match (AND), each in the way that fits it:
//    - a word naming a category ("liellopi", "kombaini") matches that
//      category and everything under it -- or a title; it does NOT match
//      descriptions, so "liellopi" doesn't bring up grass seed "for cattle";
//    - a place word ("Dobele") matches sellers there;
//    - any word matches titles, make and model; other words also match
//      descriptions.
// 4. Results whose every word matched a title, category or place come first;
//    description-only matches after them (rankListing / rankProfile).
//
// Diacritic folding in the database needs migration 0054 (search_* columns);
// before it, the original columns are searched with the stem as typed.

type CategoryRow = { id: string; parent_id: string | null; name_lv: string; name_en: string };

type Word = {
  stem: string; // folded stem: matched against search_* columns
  rawStem: string; // stem with diacritics as typed: fallback before 0054
  categoryIds: Set<string>;
  profileIdsInCategory: Set<string>;
  profileIdsInPlace: Set<string>;
};

export type Search = {
  words: Word[];
  folded: boolean; // search_* columns available (migration 0054)
};

const MAX_WORDS = 4;
// Id lists go into the request URL; keep them well under its length limit.
const MAX_IDS = 200;

// Words that say nothing about what is wanted (folded, stemmed form is
// checked too). Mode words are covered by the Pārdod/Pērk tabs.
const STOPWORDS = new Set([
  "pardod", "pardodu", "pardosana", "pardosanai", "perk", "perku", "pirkt", "pirksu", "nopirkt",
  "mekleju", "meklet", "vajag", "vajadzigs", "vajadziga", "nepieciesams", "nepieciesama",
  "piedavaju", "piedavajums", "cena", "cenas", "leti", "lets", "lēti", "jauns", "lietots",
  "ar", "un", "vai", "par", "no", "uz", "pie", "bez", "kas", "ko", "man", "ir", "pa", "lidz", "ka",
  "for", "sale", "buy", "sell", "the", "and", "with", "in", "of", "a", "an", "to", "near",
]);

// Latvian noun/adjective endings, longest first.
const ENDINGS = [
  "ajiem", "ajam", "ajai", "ajas", "ajos", "ajus",
  "iem", "ais", "ajs", "am", "ai", "as", "es", "is", "os", "us", "em", "im", "um", "ij", "ie",
  "a", "e", "i", "u", "s", "o", "š",
];

// Lower case, Latvian diacritics folded (ā -> a, ļ -> l, ...).
export function foldText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// Cut one Latvian ending, keeping at least 3 letters. Numbers and short
// words stay as they are.
export function stemWord(word: string): string {
  if (word.length <= 3 || /\d/.test(word)) return word;
  for (const ending of ENDINGS) {
    if (word.endsWith(ending) && word.length - ending.length >= 3) return word.slice(0, -ending.length);
  }
  return word;
}

// Characters that would break out of a PostgREST filter value (or act as a
// wildcard) become spaces.
function tokenize(q: string): string[] {
  return q
    .replace(/[,()"'\\%*_:;.!?/|&+=<>[\]{}]/g, " ")
    .split(/\s+/)
    .map((w) => w.trim().toLowerCase())
    .filter(Boolean);
}

// Does a category name contain a word with this stem? Compared word by
// word, by stems, either way round ("liellop" ~ "liellopi", "graud" ~
// "graudi"); a prefix counts when it's at least 4 letters.
function nameMatches(name: string, stem: string): boolean {
  for (const part of tokenize(foldText(name))) {
    const nameStem = stemWord(part);
    if (nameStem === stem) return true;
    if (stem.length >= 4 && nameStem.startsWith(stem)) return true;
    if (nameStem.length >= 4 && stem.startsWith(nameStem)) return true;
  }
  return false;
}

// Categories one word names, with everything under them.
export function categoriesForStem(stem: string, categories: CategoryRow[]): string[] {
  if (stem.length < 3) return [];
  const ids = new Set<string>();
  for (const c of categories) {
    if (nameMatches(c.name_lv, stem) || nameMatches(c.name_en, stem)) {
      for (const id of getSelfAndDescendantIds(categories, c.id)) ids.add(id);
    }
  }
  return [...ids];
}

// Words of a query worth searching for: tokens minus filler, stemmed.
export function queryWords(q: string): { stem: string; rawStem: string }[] {
  const out: { stem: string; rawStem: string }[] = [];
  const seen = new Set<string>();
  for (const token of tokenize(q)) {
    const folded = foldText(token);
    if (!folded || STOPWORDS.has(folded)) continue;
    const stem = stemWord(folded);
    if (STOPWORDS.has(stem) || seen.has(stem)) continue;
    seen.add(stem);
    // The same cut on the word as typed (diacritics kept), for the fallback.
    const rawStem = token.slice(0, Math.max(stem.length, Math.min(token.length, 3)));
    out.push({ stem, rawStem });
    if (out.length >= MAX_WORDS) break;
  }
  return out;
}

// search_* columns exist once migration 0054 has run. Checked once per
// server instance after it succeeds (a missing column fails the whole query,
// so nothing may select it before this says yes).
let foldedColumnsKnown = false;
async function hasFoldedColumns(supabase: SupabaseClient): Promise<boolean> {
  if (foldedColumnsKnown) return true;
  const { error } = await supabase.from("listings").select("search_title").limit(1);
  foldedColumnsKnown = !error;
  return foldedColumnsKnown;
}

export async function buildSearch(
  supabase: SupabaseClient,
  rawQuery: string | undefined,
  categories: CategoryRow[],
): Promise<Search | null> {
  if (!rawQuery) return null;
  const base = queryWords(rawQuery);
  if (base.length === 0) return null;
  const folded = await hasFoldedColumns(supabase);

  const words = await Promise.all(
    base.map(async ({ stem, rawStem }): Promise<Word> => {
      const categoryIds = categoriesForStem(stem, categories).slice(0, MAX_IDS);
      const placeLike = `"%${folded ? stem : rawStem}%"`;
      const [byCategory, byPlace] = await Promise.all([
        categoryIds.length > 0
          ? supabase
              .from("profile_categories")
              .select("profile_id, profiles!inner(status)")
              .in("category_id", categoryIds)
              .eq("profiles.status", "active")
              .limit(1000)
          : Promise.resolve({ data: [] as { profile_id: string }[] }),
        // A word naming a category is about the category, not a place.
        categoryIds.length > 0 || stem.length < 4
          ? Promise.resolve({ data: [] as { id: string }[] })
          : supabase
              .from("profiles")
              .select("id")
              .eq("status", "active")
              .or(folded ? `search_place.ilike.${placeLike}` : `address.ilike.${placeLike},region_name.ilike.${placeLike}`)
              .limit(MAX_IDS),
      ]);
      return {
        stem,
        rawStem,
        categoryIds: new Set(categoryIds),
        profileIdsInCategory: new Set([...new Set((byCategory.data ?? []).map((r) => r.profile_id))].slice(0, MAX_IDS)),
        profileIdsInPlace: new Set((byPlace.data ?? []).map((r) => r.id)),
      };
    }),
  );
  return { words, folded };
}

// One `or` group per word; chained, they AND together.
export function listingOrGroups(search: Search): string[] {
  return search.words.map((w) => {
    const like = `"%${search.folded ? w.stem : w.rawStem}%"`;
    const text = search.folded
      ? [`search_title.ilike.${like}`, ...(w.categoryIds.size === 0 ? [`search_body.ilike.${like}`] : [])]
      : [
          `title.ilike.${like}`,
          `manufacturer.ilike.${like}`,
          `model.ilike.${like}`,
          ...(w.categoryIds.size === 0 ? [`description.ilike.${like}`] : []),
        ];
    return [
      ...text,
      ...(w.categoryIds.size > 0 ? [`category_id.in.(${[...w.categoryIds].join(",")})`] : []),
      ...(w.profileIdsInPlace.size > 0 ? [`profile_id.in.(${[...w.profileIdsInPlace].join(",")})`] : []),
    ].join(",");
  });
}

export function profileOrGroups(search: Search): string[] {
  return search.words.map((w) => {
    const like = `"%${search.folded ? w.stem : w.rawStem}%"`;
    const text = search.folded
      ? [
          `search_name.ilike.${like}`,
          `search_place.ilike.${like}`,
          ...(w.categoryIds.size === 0 ? [`search_body.ilike.${like}`] : []),
        ]
      : [
          `business_name.ilike.${like}`,
          `address.ilike.${like}`,
          `region_name.ilike.${like}`,
          ...(w.categoryIds.size === 0 ? [`description.ilike.${like}`] : []),
        ];
    return [
      ...text,
      ...(w.profileIdsInCategory.size > 0 ? [`id.in.(${[...w.profileIdsInCategory].join(",")})`] : []),
    ].join(",");
  });
}

// Apply every word's group to a PostgREST query. Typed loosely on purpose:
// a generic constraint over the builder's own type makes TypeScript recurse
// too deep; `or` always returns the same builder.
type OrBuilder = { or: (filters: string, options?: { referencedTable?: string }) => unknown };
function applyGroups<Q>(query: Q, groups: string[], referencedTable?: string): Q {
  let q = query as unknown as OrBuilder;
  for (const group of groups) q = q.or(group, referencedTable ? { referencedTable } : undefined) as OrBuilder;
  return q as unknown as Q;
}
export function applyListingSearch<Q>(query: Q, search: Search | null): Q {
  return search ? applyGroups(query, listingOrGroups(search)) : query;
}
export function applyProfileSearch<Q>(query: Q, search: Search | null, referencedTable?: string): Q {
  return search ? applyGroups(query, profileOrGroups(search), referencedTable) : query;
}

// 0 = every word matched a title/make/model, category or place (what the
// person meant); 1 = some word only matched a description.
export function rankListing(
  search: Search,
  row: { title: string; category_id: string | null; profile_id: string; manufacturer?: string | null; model?: string | null },
): number {
  const text = foldText(`${row.title} ${row.manufacturer ?? ""} ${row.model ?? ""}`);
  const strong = search.words.every(
    (w) =>
      text.includes(w.stem) ||
      (row.category_id != null && w.categoryIds.has(row.category_id)) ||
      w.profileIdsInPlace.has(row.profile_id),
  );
  return strong ? 0 : 1;
}

export function rankProfile(
  search: Search,
  row: { id: string; business_name: string; address?: string | null },
): number {
  const text = foldText(`${row.business_name} ${row.address ?? ""}`);
  const strong = search.words.every(
    (w) => text.includes(w.stem) || w.profileIdsInCategory.has(row.id) || w.profileIdsInPlace.has(row.id),
  );
  return strong ? 0 : 1;
}

// Stable re-order: strong matches first, each group keeps its order.
export function byRank<T>(rows: T[], rank: (row: T) => number): T[] {
  return rows
    .map((row, i) => ({ row, i, r: rank(row) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map((x) => x.row);
}
