// How many industry tiles per row on the home page, per breakpoint, so the
// rows come out as even as possible (7 -> 4 + 3, never 6 + 1).

/** Fewest rows of at most `max` tiles, split as evenly as possible. */
function evenColumns(n: number, max: number): number {
  if (n <= 0) return 1;
  const rows = Math.ceil(n / max);
  return Math.ceil(n / rows);
}

export function industryColumns(n: number): { md: number; lg: number; xl: number } {
  if (n <= 0) return { md: 1, lg: 1, xl: 1 };
  // Tablet: 3 or 4 a row, whichever leaves the fullest last row.
  const lastRow = (c: number) => n % c || c;
  const md = n <= 4 ? n : lastRow(4) > lastRow(3) ? 4 : 3;
  // Laptop: up to 6 a row. Wide screens: up to 8 on one row (the tiles shrink
  // their icon and text to fit), more than that goes to even rows.
  const lg = evenColumns(n, 6);
  const xl = n <= 8 ? n : evenColumns(n, 6);
  return { md, lg, xl };
}
