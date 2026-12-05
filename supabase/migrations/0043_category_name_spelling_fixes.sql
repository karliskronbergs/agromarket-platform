-- Spelling fixes in seeded category names (0014_full_category_taxonomy.sql):
-- "Lauksaimniecības Tehnika" -> lowercase second word, matching normal
-- Latvian capitalization (only the first word of a compound name is
-- capitalized, not every word title-case style); "maisijumi" -> "maisījumi"
-- (missing the long ī).

update categories
set name_lv = 'Lauksaimniecības tehnika'
where slug = 'lauksaimnicibas-tehnika' and name_lv = 'Lauksaimniecības Tehnika';

update categories
set name_lv = 'Zālāju maisījumi'
where slug = 'zalaju-maisijumi' and name_lv = 'Zālāju maisijumi';
