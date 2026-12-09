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

// `.in("id", ids)` puts every id in the request URL (~37 characters each),
// and a few thousand of them pass the URL length servers accept. Look ids up
// in chunks instead -- a few chunks at a time -- and page each chunk past
// the 1000-row cap too. `page` gets one chunk plus a row range; give its
// query a stable order. Duplicate and empty ids are dropped.
export async function fetchAllByIds<T>(
  ids: readonly (string | null | undefined)[],
  page: (chunk: string[], from: number, to: number) => PromiseLike<{ data: T[] | null }>,
  { chunkSize = 150, concurrency = 4 }: { chunkSize?: number; concurrency?: number } = {},
): Promise<T[]> {
  const unique = [...new Set(ids.filter((id): id is string => !!id))];
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += chunkSize) chunks.push(unique.slice(i, i + chunkSize));

  const results: T[][] = new Array(chunks.length);
  let next = 0;
  async function worker() {
    while (next < chunks.length) {
      const i = next++;
      results[i] = await fetchAllRows((from, to) => page(chunks[i], from, to));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, chunks.length) }, worker));
  return results.flat();
}
