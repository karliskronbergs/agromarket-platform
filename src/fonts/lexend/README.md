# Lexend

The site's only typeface (`--font-heading`, see `src/app/[locale]/layout.tsx`).

These are the exact files Google Fonts serves for Lexend (a variable font,
split by character range: `latin`, `latin-ext` -- the Latvian ā č ē ģ ī ķ ļ
ņ š ū ž -- and `vietnamese`), copied from a `next/font/google` build on
2027-01-01. They're kept here so `next build` never downloads anything: a
Google Fonts hiccup during a build used to fail the whole Vercel deploy or CI
run ("Can't resolve '@vercel/turbopack-next/internal/font/google/font'").

The `unicode-range` of each file in layout.tsx is copied from Google's CSS
for the same files: keep them together if a file is ever replaced. The
"Lexend Fallback" face in globals.css has next/font/google's values too.

Lexend is by Bonnie Shaver-Troup, Thomas Jockin, Santiago Orozco, Héctor
Gómez and Superunion, licensed under the SIL Open Font License 1.1
(https://openfontlicense.org), which allows bundling and redistributing it
with software. Source: https://github.com/googlefonts/lexend
