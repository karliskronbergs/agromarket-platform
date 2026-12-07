-- Split "Zālāju maisījumi" (Sēklas un graudi › Zālāju sēklas) by use, the
-- way zalajuseklas.lv sorts its mixes, and move ZS Ķiveļi's imported
-- listings into them (matched on their shop product id, external_id).
--
-- "Zālāju maisījumi" stops being a leaf: new listings pick one of the
-- three; its own category page keeps showing all of them (category pages
-- include descendants). Safe to run twice.

insert into categories (slug, name_lv, name_en, parent_id, sort_order)
select v.slug, v.name_lv, v.name_en, p.id, v.sort_order
from (values
  ('zalaju-maisijumi-plausanai', 'Zālāju maisījumi pļaušanai', 'Grass mixtures for mowing', 0),
  ('zalaju-maisijumi-ganisanai', 'Zālāju maisījumi ganīšanai', 'Grass mixtures for grazing', 1),
  ('zalaju-maisijumi-plausanai-un-ganisanai', 'Zālāju maisījumi pļaušanai un ganīšanai', 'Grass mixtures for mowing and grazing', 2)
) as v(slug, name_lv, name_en, sort_order)
cross join (select id from categories where slug = 'zalaju-maisijumi') p
where not exists (select 1 from categories c where c.slug = v.slug);

-- zalajuseklas.lv "Lopkopībai — pļaušanai" (24)
update listings set category_id = (select id from categories where slug = 'zalaju-maisijumi-plausanai')
where external_source like '%zalajuseklas.lv'
  and external_id in ('898','900','902','904','906','908','910','912','914','916','918','920',
                      '922','924','926','928','930','932','934','936','938','940','942','944');

-- "Lopkopībai — ganīšanai" (7)
update listings set category_id = (select id from categories where slug = 'zalaju-maisijumi-ganisanai')
where external_source like '%zalajuseklas.lv'
  and external_id in ('878','880','882','884','886','888','890');

-- "Pļaušanai un ganīšanai" (3)
update listings set category_id = (select id from categories where slug = 'zalaju-maisijumi-plausanai-un-ganisanai')
where external_source like '%zalajuseklas.lv'
  and external_id in ('892','894','896');

-- Should return 0 rows: listings still directly in the old category.
select l.id, l.title
from listings l
join categories c on c.id = l.category_id
where c.slug = 'zalaju-maisijumi';
