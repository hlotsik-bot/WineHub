import { LEVELS, getLessons } from '@/lib/content';
import { Glass, Lock } from '@/components/ui';
import index from '@/public/data/index.json';

export const revalidate = 60;

export default async function Home() {
  const lessons = await getLessons();
  const first = lessons.find(l => l.published);
  const zones = index.reduce((a, c) => a + c.zones, 0), prods = index.reduce((a, c) => a + c.producers, 0);
  return (
    <div className="view"><div className="page">
      <div className="hero">
        <div>
          <div className="eyebrow">Навчальний винний хаб · українською</div>
          <h1>Вино <em>для себе</em> чи <em>для роботи</em></h1>
          <p>Безкоштовний спільний старт, а далі два шляхи: «Для себе» — щоб розуміти й смакувати вино, і «Професія» — для тих, хто продає, подає й радить вино. Кожен урок прив&apos;язаний до інтерактивного атласу.</p>
          <div className="actions">
            {first && <a className="btn" href={`/learn/${first.level}/${first.id}`}>Почати перший урок</a>}
            <a className="btn ghost" href="/atlas">Відкрити атлас</a>
          </div>
        </div>
        <div className="ladder" aria-hidden="true">
          {LEVELS.map(l => <div className="rung" key={l.id}><div className="glass"><Glass level={l.id} /></div><div><b>{l.name}</b><span>{l.tag}</span></div></div>)}
        </div>
      </div>

      <div className="sec"><div className="eyebrow">Як влаштоване навчання</div><h2>Почни з основ</h2>
        {(() => { const lv = LEVELS[0], ls = lessons.filter(l => l.level === lv.id); return (
          <a className="lv start-card" href={`/learn/${lv.id}`}>
            <div><span className="eyebrow">{lv.tag}</span>
              <h3>{lv.name}</h3><p>{lv.intro}</p></div>
            <div className="meta"><span className={`pill ${lv.price[0]}`}>{lv.price[1]}</span><span>{lv.modules.length} модулів · {ls.length} уроків</span></div>
          </a>); })()}
        <div className="fork-q">Далі обери свій шлях: ти цікавишся вином для себе чи працюєш з ним?</div>
        <div className="tracks">
          {LEVELS.slice(1).map(lv => {
            const ls = lessons.filter(l => l.level === lv.id);
            const mods = lv.shared ? lv.modules : lv.modules.slice(-2);
            return (
              <a className="lv" href={`/learn/${lv.id}`} key={lv.id}>
                <div className="head"><span className="eyebrow">{lv.tag}</span><span className={`pill ${lv.price[0]}`}><Lock />{lv.price[1]}</span></div>
                <h3>{lv.name}</h3><p>{lv.intro}</p>
                <ul>{lv.shared ? <li>8 спільних модулів у поглибленій версії</li> : <li>8 модулів: виноградник, виноробство, регіони світу, дегустація</li>}{mods.map(m => <li key={m}>{m}</li>)}</ul>
                <div className="meta"><span>{lv.modules.length + (lv.shared?.length || 0)} модулів · {ls.length} уроків</span></div>
              </a>
            );
          })}
        </div>
      </div>

      {first && (
        <div className="sec"><div className="cont">
          <div><div className="eyebrow">Продовжити навчання · {first.module}</div><h3>{first.title}</h3><p>{first.minutes ? `${first.minutes} хвилин · ` : ''}тест із {first.quiz.length} питань</p></div>
          <a className="btn" href={`/learn/${first.level}/${first.id}`}>До уроку</a>
        </div></div>
      )}

      <div className="sec"><div className="atlas-teaser">
        <div>
          <div className="eyebrow">Атлас вина</div><h3>Карта всього навчання</h3>
          <p>Кожен регіон на мапі веде до уроків про нього, а кожен урок відкриває своє місце на мапі. Наближай глобус, і зони діляться на дрібніші, аж до окремих шато.</p>
          <div className="stats"><div><b>{index.length}</b><span>країн</span></div><div><b>{zones}</b><span>зон</span></div><div><b>{prods}</b><span>виробників</span></div></div>
          <a className="btn ghost" href="/atlas">Відкрити атлас</a>
        </div>
      </div></div>
      <footer className="site-foot"><span>Винний хаб · навчання вину українською</span><a href="/admin">Вхід</a></footer>
    </div></div>
  );
}
