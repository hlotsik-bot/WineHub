# Винний хаб

Навчання вину українською (три рівні, від першого келиха до WSET) з інтерактивним атласом винних регіонів світу.

**Стек:** Next.js 15 · MapLibre GL (мапа MapTiler) · Supabase (база й акаунти) · Vercel (хостинг).

## Як це влаштовано

- `public/data/*.json` — межі зон атласу по країнах (18 країн) і світова мапа. Змінюються лише при перезбиранні атласу.
- `supabase/migrations/001_schema.sql` — таблиці, ролі й правила доступу.
- `supabase/seed/` — стартовий вміст: тексти зон, виробники, вина, програма уроків.
- `app/` — сторінки: головна, рівні й уроки (`/learn`), атлас (`/atlas`), адмінка (`/admin`).
- Поки база порожня, сайт показує вбудований вміст, тож він працює й до заповнення Supabase.

## Налаштування

1. **Supabase → SQL Editor:** по черзі виконати `supabase/migrations/001_schema.sql`, потім `supabase/seed/01_atlas.sql` і `supabase/seed/02_lessons.sql`.
2. **Supabase → Authentication → Users → Add user:** створити свій акаунт (email + пароль), потім у SQL Editor:
   `update public.profiles set role = 'admin' where email = 'твій@email';`
3. **Vercel:** Import репозиторію, у Environment Variables додати:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NEXT_PUBLIC_MAPTILER_KEY` (без нього мапа працює у спрощеному вигляді, без рельєфу й підписів MapTiler)

Секретний ключ Supabase (service role) цьому сайту не потрібен і ніде не зберігається.

## Локальний запуск

```bash
npm install
cp .env.example .env.local   # і заповнити значення
npm run dev
```

## Джерела даних атласу

Межі адміністративних одиниць — geoBoundaries (CC BY 4.0), France GeoJSON, openpolis, es-atlas, VG250 (© BKG); межі AVA США — UC Davis Library AVA project (CC0); межі AOC Франції — «Délimitation parcellaire des AOC viticoles» INAO, data.gouv.fr (Licence Ouverte / Etalab), спрощені для карти; межі GI Австралії — Wine Australia Open Data Hub (Wine Geographical Indications Australia); річки й озера — Natural Earth; рельєф у прототипі — ETOPO1 (NOAA) через fatiando-data (CC BY 4.0).

### Точність меж

Кожна зона має поле `b`: `o` — офіційні межі (AVA у США, делімітація INAO у Франції, GI Wine Australia), `c` — зібрані з кордонів громад, `u` — умовні. Картка зони показує це підписом.
