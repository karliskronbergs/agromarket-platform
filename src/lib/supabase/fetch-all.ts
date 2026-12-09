// Supabase (PostgREST) returns at most 1000 rows per request, silently.
// Reads a query page by page until a short page; `page` must build a fresh
// query with a stable order (e.g. ending in .order("id")) and apply the range.
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null }>,
  { pageSize = 1000, max = 20000 }: { pageSize?: number; max?: number } = {},
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < max; from += pageSize) {
    const { data } = await page(from, from + pageSize - 1);
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}
