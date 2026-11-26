-- Table access for the website. Newer Supabase projects do not expose new tables to the API
-- automatically; row level security (001_schema.sql) still decides who may read or change what.
grant usage on schema public to anon, authenticated;
grant select on public.countries, public.zones, public.producers, public.wines, public.lessons to anon, authenticated;
grant insert, update, delete on public.countries, public.zones, public.producers, public.wines, public.lessons to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.progress to authenticated;
