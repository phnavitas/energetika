-- A projekthez csatolt tervlapok (PDF) és a belőlük épített 3D-modell tárolója (Balázs, 2026-11-30: „a beolvasott
-- rajzok és 3dmodellek maradjanak a projekthez kapcsolva, és bármikor legyen megnézhető”).
-- Útvonal: tervek/<projekt id>/<fájl id> – olvasni, írni, törölni csak a projekt irodájának tagjai tudják
-- (projekt_sajat, 20261018000001_alap.sql). A vödör privát; a fájlok személyes adatot tartalmazhatnak.

insert into storage.buckets (id, name, public, file_size_limit)
values ('tervek', 'tervek', false, 104857600)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create or replace function tervek_projekt_sajat(nev text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when split_part(nev, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then projekt_sajat(split_part(nev, '/', 1)::uuid) else false end
$$;
revoke execute on function tervek_projekt_sajat(text) from public, anon;
grant execute on function tervek_projekt_sajat(text) to authenticated;

drop policy if exists tervek_olvas on storage.objects;
drop policy if exists tervek_beszur on storage.objects;
drop policy if exists tervek_modosit on storage.objects;
drop policy if exists tervek_torol on storage.objects;
create policy tervek_olvas on storage.objects for select to authenticated
  using (bucket_id = 'tervek' and tervek_projekt_sajat(name));
create policy tervek_beszur on storage.objects for insert to authenticated
  with check (bucket_id = 'tervek' and tervek_projekt_sajat(name));
create policy tervek_modosit on storage.objects for update to authenticated
  using (bucket_id = 'tervek' and tervek_projekt_sajat(name)) with check (bucket_id = 'tervek' and tervek_projekt_sajat(name));
create policy tervek_torol on storage.objects for delete to authenticated
  using (bucket_id = 'tervek' and tervek_projekt_sajat(name));
