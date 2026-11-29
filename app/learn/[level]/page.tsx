import { notFound } from 'next/navigation';
import { LEVELS, getLessons } from '@/lib/content';
import { Lock } from '@/components/ui';

export const revalidate = 60;
export function generateStaticParams() { return LEVELS.map(l => ({ level: String(l.id) })); }

export default async function LevelPage({ params }: { params: Promise<{ level: string }> }) {
  const { level } = await params;
  const lv = LEVELS.find(l => String(l.id) === level);
  if (!lv) notFound();
  const lessons = await getLessons(lv.id);
  const locked = lv.id > 1;
  const mods = lv.modules.map(m => ({ name: m, items: lessons.filter(l => l.module === m) }));
  return (
    <div className="view"><div className="page narrow">
      <a className="back" href="/">← На головну</a>
      <div className="lvhead">
        <div className="row"><span className="eyebrow">{lv.tag}</span><span className={`pill ${lv.price[0]}`}>{locked && <Lock />}{lv.price[1]}</span></div>
        <h1>{lv.name}</h1><p>{lv.intro}</p><p><b>Результат:</b> {lv.outcome}</p>
        <div className="eyebrow">{lv.shared ? `${lv.shared.length} спільних + ${lv.modules.length} професійних модулів` : `${lv.modules.length} модулів`} · {lessons.length} уроків</div>
      </div>
      {locked && <div className="lockbox"><p>{lv.id === 2 ? 'Трек відкриватиметься з підпискою.' : 'Курс купуватиметься окремо, з доступом на 12 місяців.'} Поки можна переглянути програму.</p></div>}
      {lv.shared && (
        <section className="shared">
          <h3>Спільні модулі, поглиблена версія</h3>
          <p>Ті самі теми, що в треку <a href="/learn/2">«Для себе»</a>, але з професійною глибиною: класифікації, причини стилю, письмові пояснення.</p>
          <ol>{lv.shared.map(m => <li key={m}>{m}</li>)}</ol>
        </section>
      )}
      {lv.shared && <h2 className="mods-h">Професійні модулі</h2>}
      <div className="mods">
        {mods.map((m, i) => (
          <section className="mod" key={m.name}>
            <header><span className="n">Модуль {i + 1}</span><h3>{m.name}</h3></header>
            <ul className={`lessons${locked ? ' locked' : ''}`}>
              {m.items.map((l, j) => (
                <li key={l.id} className={l.published ? 'ready' : ''}>
                  <span className="t">{l.published ? <a href={`/learn/${lv.id}/${l.id}`}>{l.title}</a> : l.title}
                    <span className="d">Урок {i + 1}.{j + 1}{l.published && l.minutes ? ` · ${l.minutes} хв` : ''}</span></span>
                  {l.published ? <span className="pill free">Доступний</span> : <span className="pill soon">Скоро</span>}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div></div>
  );
}
