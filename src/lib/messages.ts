// Picks a subset of the locale's message namespaces for a scoped
// NextIntlClientProvider -- see pickMessages() call sites: only the root
// layout's own `NextIntlClientProvider` is global, so whatever it's given
// ships to every single page, logged in or not (e.g. an Admin-namespace
// string is readable in a logged-out visitor's page source otherwise).
// Route-specific layouts/bodies pass their own subset instead of the whole
// locale file.
export function pickMessages<T extends Record<string, unknown>>(
  messages: T,
  keys: (keyof T)[],
): Partial<T> {
  const picked: Partial<T> = {};
  for (const key of keys) {
    if (key in messages) picked[key] = messages[key];
  }
  return picked;
}
