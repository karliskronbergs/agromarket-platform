export type CategoryRow = {
  id: string;
  slug?: string;
  name_lv: string;
  name_en: string;
  parent_id: string | null;
};

// The minimal shape every tree-traversal helper below actually needs --
// CategoryRow satisfies it, but so does LocalizedCategoryRow (a single-
// locale-resolved row for client components, see below), without forcing
// every caller to carry both language names just to build/walk a tree.
export type CategoryIdentity = {
  id: string;
  slug?: string;
  parent_id: string | null;
};

// A category row resolved to one language's name -- pass this to client
// components instead of the bilingual CategoryRow so name_lv/name_en for
// every category in the tree (~150 rows) don't both cross into the client
// bundle when only one is ever displayed at a time.
export type LocalizedCategoryRow = CategoryIdentity & { name: string };

export type CategoryNode<T extends CategoryIdentity = CategoryRow> = T & { children: CategoryNode<T>[] };

export function buildCategoryTree<T extends CategoryIdentity>(categories: T[]): CategoryNode<T>[] {
  const byId = new Map<string, CategoryNode<T>>();
  categories.forEach((c) => byId.set(c.id, { ...c, children: [] }));

  const roots: CategoryNode<T>[] = [];
  for (const node of byId.values()) {
    if (node.parent_id && byId.has(node.parent_id)) {
      byId.get(node.parent_id)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function flattenCategoryTree<T extends CategoryIdentity>(
  nodes: CategoryNode<T>[],
  depth = 0,
): Array<{ node: CategoryNode<T>; depth: number }> {
  const out: Array<{ node: CategoryNode<T>; depth: number }> = [];
  for (const node of nodes) {
    out.push({ node, depth });
    out.push(...flattenCategoryTree(node.children, depth + 1));
  }
  return out;
}

export function findCategoryPath<T extends CategoryIdentity>(
  nodes: CategoryNode<T>[],
  id?: string | null,
): CategoryNode<T>[] {
  if (!id) return [];
  for (const node of nodes) {
    if (node.id === id) return [node];
    const childPath = findCategoryPath(node.children, id);
    if (childPath.length > 0) return [node, ...childPath];
  }
  return [];
}

// A parent and one of its own descendants can both end up checked at once
// in a multi-select subcategory picker (the tree goes 3-4 levels deep, and
// every depth is selectable). Counting both would double-count: a checked
// ancestor's count already rolls up every checked descendant beneath it.
// `rootId` bounds the walk to one root's own branch (a dropdown only ever
// resolves ancestors up to the root chip it belongs to, never past it).
export function hasCheckedAncestor<T extends CategoryIdentity>(
  id: string,
  checked: ReadonlySet<string>,
  descendantById: ReadonlyMap<string, T>,
  rootId: string,
): boolean {
  let current = descendantById.get(id);
  while (current?.parent_id && current.parent_id !== rootId) {
    if (checked.has(current.parent_id)) return true;
    current = descendantById.get(current.parent_id);
  }
  return false;
}

// Sums `counts` across only the topmost checked id in each branch, so a
// checked parent + checked child never get added together.
export function sumTopmostCheckedCounts<T extends CategoryIdentity>(
  checked: ReadonlySet<string>,
  descendantById: ReadonlyMap<string, T>,
  rootId: string,
  counts: Record<string, number>,
): number {
  return Array.from(checked)
    .filter((id) => !hasCheckedAncestor(id, checked, descendantById, rootId))
    .reduce((sum, id) => sum + (counts[id] ?? 0), 0);
}

export function getSelfAndDescendantIds(categories: CategoryIdentity[], rootId: string): string[] {
  const childrenByParent = new Map<string, string[]>();
  for (const c of categories) {
    if (!c.parent_id) continue;
    const siblings = childrenByParent.get(c.parent_id) ?? [];
    siblings.push(c.id);
    childrenByParent.set(c.parent_id, siblings);
  }

  const ids: string[] = [rootId];
  const stack = [rootId];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const childId of childrenByParent.get(current) ?? []) {
      ids.push(childId);
      stack.push(childId);
    }
  }
  return ids;
}

// Ancestor chain of `id` (root first, `id` last), walking parent_id links.
// Empty if `id` is unknown or the chain is broken.
function ancestorChain<T extends CategoryIdentity>(byId: ReadonlyMap<string, T>, id: string): T[] {
  const chain: T[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    if (!current.parent_id) return chain;
    current = byId.get(current.parent_id);
  }
  return [];
}

// Clean, crawlable URL path for a category on the map, without the locale:
// /map/<mode>/<root-slug> for a root category, /map/<mode>/<root-slug>/<slug>
// for any subcategory at any depth (category slugs are globally unique, so
// the subcategory's own slug identifies it). Null if a slug is missing.
export function categoryMapPath<T extends CategoryIdentity>(
  categories: T[],
  id: string,
  mode: string,
  base: "/map" | "/sludinajumi" = "/map",
): string | null {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const chain = ancestorChain(byId, id);
  if (chain.length === 0) return null;
  const root = chain[0];
  const self = chain[chain.length - 1];
  if (!root.slug || !self.slug) return null;
  return chain.length === 1 ? `${base}/${mode}/${root.slug}` : `${base}/${mode}/${root.slug}/${self.slug}`;
}

// Inverse of categoryMapPath: the root and subcategory a /<root>/<sub> path
// names, or null when either slug is unknown or the subcategory doesn't
// actually sit under that root.
export function resolveSubcategoryPath<T extends CategoryIdentity>(
  categories: T[],
  rootSlug: string,
  subSlug: string,
): { root: T; sub: T } | null {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const sub = categories.find((c) => c.slug === subSlug && c.parent_id);
  if (!sub) return null;
  const chain = ancestorChain(byId, sub.id);
  const root = chain[0];
  if (!root || root.slug !== rootSlug) return null;
  return { root, sub };
}

// Link target for a catalog (/sludinajumi) filter state: the clean
// /sludinajumi/<mode>/<root>[/<sub>] path when a category is selected
// (one subcategory -> its own path; several -> the root path with
// ?subcategories=), the rest of the filters (region, q, ...) as query.
export function catalogHref<T extends CategoryIdentity>(
  categories: T[],
  query: Record<string, string | undefined>,
): { pathname: string; query: Record<string, string> } {
  const mode = query.mode ?? "sell";
  const subIds = (query.subcategories ?? "").split(",").filter(Boolean);
  const focus = subIds.length === 1 ? subIds[0] : query.category;
  const path = focus ? categoryMapPath(categories, focus, mode, "/sludinajumi") : null;

  const rest: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (!value) continue;
    if (path && (key === "mode" || key === "category")) continue;
    if (path && key === "subcategories" && subIds.length === 1) continue;
    rest[key] = value;
  }
  return { pathname: path ?? "/sludinajumi", query: rest };
}
