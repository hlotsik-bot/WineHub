'use client';
// Admin panel: sign in with a Supabase account that has role 'admin', then edit producers, wines, zones and lessons.
import { useEffect, useMemo, useState } from 'react';
import { supabase, hasSupabase } from '@/lib/supabase';

type Row = Record<string, any>;
const WINE_TYPES = [['red', 'Червоне'], ['white', 'Біле'], ['rose', 'Рожеве'], ['orange', 'Бурштинове'], ['sparkling', 'Ігристе'], ['sweet', 'Солодке'], ['fortified', 'Кріплене']];
const csv = (s: string) => s.split(',').map(x => x.trim()).filter(Boolean);

export default function Admin() {
  const sb = supabase();
  const [user, setUser] = useState<any>(null);
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<'producers' | 'zones' | 'lessons'>('producers');

  useEffect(() => {
    if (!sb) return;
    sb.auth.getUser().then(({ data }) => setUser(data.user));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setUser(s?.user || null));
    return () => sub.subscription.unsubscribe();
  }, [sb]);
  useEffect(() => { if (sb && user) sb.rpc('is_admin').then(({ data }) => setAdmin(!!data)); else setAdmin(null); }, [sb, user]);

  if (!hasSupabase || !sb) return <Box><h1>Адмінка</h1><p>Supabase ще не підключений: додай NEXT_PUBLIC_SUPABASE_URL і NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY у налаштуваннях Vercel.</p></Box>;
  if (!user) return <Login />;
  if (admin === null) return <Box><p>Перевіряю доступ…</p></Box>;
  if (!admin) return (
    <Box><h1>Немає прав адміністратора</h1>
      <p>Ти увійшов як <b>{user.email}</b>, але цей акаунт не має ролі admin. Виконай у Supabase → SQL Editor:</p>
      <pre className="code">{`update public.profiles set role = 'admin' where email = '${user.email}';`}</pre>
      <p><button className="btn ghost" onClick={() => sb.auth.signOut()}>Вийти</button></p></Box>
  );
  return (
    <div className="view"><div className="page admin">
      <div className="adm-head"><h1>Адмінка</h1><span className="muted">{user.email}</span><button className="btn ghost sm" onClick={() => sb.auth.signOut()}>Вийти</button></div>
      <div className="adm-tabs" role="tablist">
        {([['producers', 'Виробники й вина'], ['zones', 'Зони'], ['lessons', 'Уроки']] as const).map(([k, t]) =>
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}</button>)}
      </div>
      {tab === 'producers' && <Producers />}
      {tab === 'zones' && <Zones />}
      {tab === 'lessons' && <Lessons />}
    </div></div>
  );
}

const Box = ({ children }: { children: React.ReactNode }) => <div className="view"><div className="page narrow admin">{children}</div></div>;

function Login() {
  const sb = supabase()!;
  const [email, setEmail] = useState(''); const [pw, setPw] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  return (
    <Box><h1>Вхід в адмінку</h1>
      <form className="form" onSubmit={async e => { e.preventDefault(); setBusy(true); setErr(''); const { error } = await sb.auth.signInWithPassword({ email, password: pw }); setBusy(false); if (error) setErr('Не вдалося увійти: перевір email і пароль.'); }}>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username" /></label>
        <label>Пароль<input type="password" value={pw} onChange={e => setPw(e.target.value)} required autoComplete="current-password" /></label>
        {err && <p className="err">{err}</p>}
        <button className="btn" disabled={busy}>{busy ? 'Входжу…' : 'Увійти'}</button>
      </form>
      <p className="muted">Акаунт створюється в Supabase → Authentication → Users → Add user.</p>
    </Box>
  );
}

function useCountries() {
  const [list, setList] = useState<Row[]>([]);
  useEffect(() => { supabase()!.from('countries').select('code,name').order('ord').then(({ data }) => setList(data || [])); }, []);
  return list;
}
function useZones(country: string) {
  const [zones, setZones] = useState<Row[]>([]);
  const reload = () => { if (country) supabase()!.from('zones').select('*').eq('country', country).then(({ data }) => setZones(sortTree(data || []))); };
  useEffect(reload, [country]); // eslint-disable-line react-hooks/exhaustive-deps
  return [zones, reload] as const;
}
/** Parent before children, siblings in map order. */
function sortTree(rows: Row[]) {
  const kids = new Map<string | null, Row[]>();
  for (const r of rows) { const k = r.parent_id || null; (kids.get(k) || kids.set(k, []).get(k)!).push(r); }
  const out: Row[] = []; const walk = (p: string | null) => { for (const r of (kids.get(p) || []).sort((a, b) => a.ord - b.ord)) { out.push(r); walk(r.id); } }; walk(null);
  return out;
}
function Status({ msg }: { msg: string }) { return msg ? <span className={`status${msg.startsWith('Помилка') ? ' bad' : ''}`} aria-live="polite">{msg}</span> : null; }

// ---------- producers ----------
function Producers() {
  const sb = supabase()!;
  const countries = useCountries();
  const [country, setCountry] = useState('');
  const [zones] = useZones(country);
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Row | null>(null);
  const load = () => { if (country) sb.from('producers').select('*, wines(*)').eq('country', country).order('name').then(({ data }) => setRows(data || [])); };
  useEffect(load, [country]); // eslint-disable-line react-hooks/exhaustive-deps
  const zname = useMemo(() => Object.fromEntries(zones.map(z => [z.id, z.name])), [zones]);
  const shown = rows.filter(r => !q || (r.name + ' ' + (zname[r.zone_id] || '')).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="adm-grid">
      <div className="adm-list">
        <select value={country} onChange={e => { setCountry(e.target.value); setEdit(null); }}><option value="">Обери країну…</option>{countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
        {country && <>
          <input placeholder="Пошук виробника або зони" value={q} onChange={e => setQ(e.target.value)} />
          <button className="btn sm" onClick={() => setEdit({ country, name: '', place: '', story: '', zone_id: '', wines: [] })}>+ Новий виробник</button>
          <ul>{shown.map(r => <li key={r.id}><button className={edit?.id === r.id ? 'on' : ''} onClick={() => setEdit(r)}><b>{r.name}</b><span>{zname[r.zone_id] || 'на рівні країни'} · {r.wines?.length || 0} вин</span></button></li>)}</ul>
        </>}
      </div>
      {edit && <ProducerForm key={edit.id || 'new'} row={edit} zones={zones} onSaved={r => { load(); setEdit(r); }} onDeleted={() => { load(); setEdit(null); }} />}
    </div>
  );
}

function ProducerForm({ row, zones, onSaved, onDeleted }: { row: Row; zones: Row[]; onSaved: (r: Row) => void; onDeleted: () => void }) {
  const sb = supabase()!;
  const [p, setP] = useState<Row>({ ...row });
  const [wines, setWines] = useState<Row[]>([...(row.wines || [])].sort((a, b) => a.ord - b.ord));
  const [msg, setMsg] = useState('');
  const set = (k: string, v: any) => setP({ ...p, [k]: v });
  const setW = (i: number, k: string, v: any) => setWines(wines.map((w, j) => j === i ? { ...w, [k]: v } : w));
  async function save() {
    setMsg('Зберігаю…');
    const { wines: _w, ...body } = p;
    const rec = { ...body, zone_id: body.zone_id || null, lon: body.lon === '' || body.lon == null ? null : +body.lon, lat: body.lat === '' || body.lat == null ? null : +body.lat };
    const { data, error } = await sb.from('producers').upsert(rec, { defaultToNull: false }).select().single();
    if (error) return setMsg('Помилка: ' + error.message);
    const keep = wines.filter(w => w.id).map(w => w.id);
    const gone = (row.wines || []).filter((w: Row) => !keep.includes(w.id)).map((w: Row) => w.id);
    if (gone.length) await sb.from('wines').delete().in('id', gone);
    if (wines.length) {
      const ws = wines.map((w, i) => ({ ...w, producer_id: data.id, ord: i, notes: Array.isArray(w.notes) ? w.notes : csv(w.notes || ''), body: w.body === '' ? null : w.body, acid: w.acid === '' ? null : w.acid, tannin: w.tannin === '' ? null : w.tannin }));
      const { error: e2 } = await sb.from('wines').upsert(ws, { defaultToNull: false });
      if (e2) return setMsg('Помилка у винах: ' + e2.message);
    }
    const { data: fresh } = await sb.from('producers').select('*, wines(*)').eq('id', data.id).single();
    setMsg('Збережено. На сайті з\'явиться протягом хвилини.'); onSaved(fresh || data);
  }
  async function remove() {
    if (!p.id || !confirm(`Видалити «${p.name}» разом з винами?`)) return;
    const { error } = await sb.from('producers').delete().eq('id', p.id);
    if (error) setMsg('Помилка: ' + error.message); else onDeleted();
  }
  return (
    <div className="form adm-form">
      <h2>{p.id ? p.name || 'Виробник' : 'Новий виробник'}</h2>
      <label>Назва<input value={p.name} onChange={e => set('name', e.target.value)} /></label>
      <label>Зона<select value={p.zone_id || ''} onChange={e => set('zone_id', e.target.value)}><option value="">— на рівні країни —</option>{zones.map(z => <option key={z.id} value={z.id}>{' '.repeat((z.depth - 1) * 3)}{z.name}</option>)}</select></label>
      <div className="two"><label>Місце (село, місто)<input value={p.place || ''} onChange={e => set('place', e.target.value)} /></label><label>Рік заснування<input value={p.founded || ''} onChange={e => set('founded', e.target.value)} /></label></div>
      <div className="two"><label>Довгота (lon)<input inputMode="decimal" value={p.lon ?? ''} onChange={e => set('lon', e.target.value)} placeholder="напр. 4.85" /></label><label>Широта (lat)<input inputMode="decimal" value={p.lat ?? ''} onChange={e => set('lat', e.target.value)} placeholder="напр. 45.04" /></label></div>
      <p className="muted small">Координати можна взяти з Google Maps: права кнопка на місці → перше число широта, друге довгота.</p>
      <label>Історія<textarea rows={4} value={p.story || ''} onChange={e => set('story', e.target.value)} /></label>
      <h3>Вина</h3>
      {wines.map((w, i) => (
        <fieldset key={w.id || `n${i}`} className="wine-edit">
          <div className="two"><label>Назва вина<input value={w.name || ''} onChange={e => setW(i, 'name', e.target.value)} /></label>
            <label>Тип<select value={w.type || ''} onChange={e => setW(i, 'type', e.target.value)}><option value="">—</option>{WINE_TYPES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label></div>
          <div className="two"><label>Стиль<input value={w.style || ''} onChange={e => setW(i, 'style', e.target.value)} placeholder="Сухе" /></label><label>Сорти<input value={w.grapes || ''} onChange={e => setW(i, 'grapes', e.target.value)} /></label></div>
          <label>Опис<textarea rows={2} value={w.story || ''} onChange={e => setW(i, 'story', e.target.value)} /></label>
          <div className="three">{(['body', 'acid', 'tannin'] as const).map(k => <label key={k}>{({ body: 'Тіло', acid: 'Кислотність', tannin: 'Таніни' })[k]} (0–5)<input type="number" min={0} max={5} value={w[k] ?? ''} onChange={e => setW(i, k, e.target.value === '' ? '' : +e.target.value)} /></label>)}</div>
          <label>Аромати через кому<input value={Array.isArray(w.notes) ? w.notes.join(', ') : w.notes || ''} onChange={e => setW(i, 'notes', e.target.value)} /></label>
          <div className="three"><label>До страв<input value={w.pairing || ''} onChange={e => setW(i, 'pairing', e.target.value)} /></label><label>Подача<input value={w.temp || ''} onChange={e => setW(i, 'temp', e.target.value)} /></label><label>Потенціал<input value={w.aging || ''} onChange={e => setW(i, 'aging', e.target.value)} /></label></div>
          <button type="button" className="link-bad" onClick={() => setWines(wines.filter((_, j) => j !== i))}>Прибрати вино</button>
        </fieldset>
      ))}
      <button type="button" className="btn ghost sm" onClick={() => setWines([...wines, { name: '', type: 'red', notes: [] }])}>+ Додати вино</button>
      <div className="actions"><button className="btn" onClick={save}>Зберегти</button>{p.id && <button className="link-bad" onClick={remove}>Видалити виробника</button>}<Status msg={msg} /></div>
    </div>
  );
}

// ---------- zones ----------
function Zones() {
  const sb = supabase()!;
  const countries = useCountries();
  const [country, setCountry] = useState('');
  const [zones, reload] = useZones(country);
  const [edit, setEdit] = useState<Row | null>(null);
  const [msg, setMsg] = useState('');
  async function save() {
    if (!edit) return; setMsg('Зберігаю…');
    let crus = edit.crus;
    if (typeof edit._crus === 'string') { try { crus = edit._crus.trim() ? JSON.parse(edit._crus) : null; } catch { return setMsg('Помилка: список крю має бути у форматі JSON'); } }
    const { error } = await sb.from('zones').update({ name: edit.name, kind: edit.kind, intro: edit.intro, grapes: typeof edit.grapes === 'string' ? csv(edit.grapes) : edit.grapes, crus }).eq('id', edit.id);
    setMsg(error ? 'Помилка: ' + error.message : 'Збережено.'); if (!error) reload();
  }
  return (
    <div className="adm-grid">
      <div className="adm-list">
        <select value={country} onChange={e => { setCountry(e.target.value); setEdit(null); }}><option value="">Обери країну…</option>{countries.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select>
        <ul>{zones.map(z => <li key={z.id}><button className={edit?.id === z.id ? 'on' : ''} style={{ paddingLeft: 8 + (z.depth - 1) * 14 }} onClick={() => { setEdit({ ...z }); setMsg(''); }}><b>{z.name}</b><span>{z.kind}</span></button></li>)}</ul>
      </div>
      {edit && (
        <div className="form adm-form" key={edit.id}>
          <h2>{edit.name}</h2>
          <p className="muted small">Межі зони на мапі змінюються лише в коді атласу; тут редагується текст.</p>
          <div className="two"><label>Назва<input value={edit.name} onChange={e => setEdit({ ...edit, name: e.target.value })} /></label><label>Тип (AOC, DOC, Регіон…)<input value={edit.kind} onChange={e => setEdit({ ...edit, kind: e.target.value })} /></label></div>
          <label>Опис<textarea rows={6} value={edit.intro} onChange={e => setEdit({ ...edit, intro: e.target.value })} /></label>
          <label>Сорти через кому<input value={Array.isArray(edit.grapes) ? edit.grapes.join(', ') : edit.grapes} onChange={e => setEdit({ ...edit, grapes: e.target.value })} /></label>
          <label>Списки (гран крю, ділянки) у форматі JSON<textarea rows={6} className="mono" value={edit._crus ?? (edit.crus ? JSON.stringify(edit.crus, null, 1) : '')} onChange={e => setEdit({ ...edit, _crus: e.target.value })} placeholder='[{"t":"Гран крю","items":["Montrachet"]}]' /></label>
          <div className="actions"><button className="btn" onClick={save}>Зберегти</button><Status msg={msg} /></div>
        </div>
      )}
    </div>
  );
}

// ---------- lessons ----------
function Lessons() {
  const sb = supabase()!;
  const [rows, setRows] = useState<Row[]>([]);
  const [edit, setEdit] = useState<Row | null>(null);
  const [msg, setMsg] = useState('');
  const load = () => sb.from('lessons').select('*').order('level').order('ord').then(({ data }) => setRows(data || []));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function save() {
    if (!edit) return; setMsg('Зберігаю…');
    let quiz = edit.quiz;
    if (typeof edit._quiz === 'string') { try { quiz = edit._quiz.trim() ? JSON.parse(edit._quiz) : []; } catch { return setMsg('Помилка: тест має бути у форматі JSON'); } }
    const { _quiz, ...rec } = edit;
    const { error } = await sb.from('lessons').upsert({ ...rec, quiz, minutes: rec.minutes === '' ? null : rec.minutes, zone_ids: typeof rec.zone_ids === 'string' ? csv(rec.zone_ids) : rec.zone_ids });
    setMsg(error ? 'Помилка: ' + error.message : 'Збережено.'); if (!error) load();
  }
  return (
    <div className="adm-grid">
      <div className="adm-list">
        <ul>{rows.map(l => <li key={l.id}><button className={edit?.id === l.id ? 'on' : ''} onClick={() => { setEdit({ ...l }); setMsg(''); }}><b>{l.title}</b><span>Р{l.level} · {l.module} · {l.published ? 'опубліковано' : 'чернетка'}</span></button></li>)}</ul>
      </div>
      {edit && (
        <div className="form adm-form" key={edit.id}>
          <h2>{edit.title}</h2>
          <label>Назва<input value={edit.title} onChange={e => setEdit({ ...edit, title: e.target.value })} /></label>
          <div className="three"><label>Модуль<input value={edit.module} onChange={e => setEdit({ ...edit, module: e.target.value })} /></label><label>Хвилин<input type="number" value={edit.minutes ?? ''} onChange={e => setEdit({ ...edit, minutes: e.target.value === '' ? '' : +e.target.value })} /></label>
            <label className="check"><input type="checkbox" checked={!!edit.published} onChange={e => setEdit({ ...edit, published: e.target.checked })} /> Опубліковано</label></div>
          <label>Вступ<textarea rows={2} value={edit.lead} onChange={e => setEdit({ ...edit, lead: e.target.value })} /></label>
          <label>Текст уроку (Markdown: ## заголовок, **жирний**, - список)<textarea rows={16} className="mono" value={edit.body} onChange={e => setEdit({ ...edit, body: e.target.value })} /></label>
          <label>Тест у форматі JSON<textarea rows={8} className="mono" value={edit._quiz ?? JSON.stringify(edit.quiz || [], null, 1)} onChange={e => setEdit({ ...edit, _quiz: e.target.value })} placeholder='[{"q":"Питання?","o":["А","Б"],"a":0,"why":"Пояснення"}]' /></label>
          <label>Зони атласу (id через кому, напр. fr.0)<input value={Array.isArray(edit.zone_ids) ? edit.zone_ids.join(', ') : edit.zone_ids} onChange={e => setEdit({ ...edit, zone_ids: e.target.value })} /></label>
          <div className="actions"><button className="btn" onClick={save}>Зберегти</button>{edit.published && <a className="btn ghost sm" href={`/learn/${edit.level}/${edit.id}`} target="_blank">Відкрити на сайті</a>}<Status msg={msg} /></div>
        </div>
      )}
    </div>
  );
}
