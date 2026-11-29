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
          <h1>Вино <em>від А до Я</em></h1>
          <p>Навчання, яке допоможе по-справжньому розуміти вино: що в келиху, звідки воно і чому смакує саме так. Кожен урок прив&apos;язаний до інтерактивного атласу винних регіонів світу.</p>
          <div className="actions">
            <a className="btn" href="#learn">Обрати навчання</a>
            <a className="btn ghost" href="/atlas">Відкрити атлас</a>
          </div>
        </div>
        <div className="ladder" aria-hidden="true">
          {LEVELS.slice(0, 3).map(l => <div className="rung" key={l.id}><div className="glass"><Glass level={l.id} /></div><div><b>{l.name}</b><span>{l.tag}</span></div></div>)}
        </div>
      </div>

      <div className="sec" id="learn"><div className="eyebrow">Навчання</div><h2>Обери свій рівень</h2>
        <p className="sec-lead">Три рівні знань: почни з нуля або з того місця, де ти вже є.</p>
        <div className="levels">
          {LEVELS.slice(0, 3).map(lv => {
            const ls = lessons.filter(l => l.level === lv.id);
            return (
              <a className="lv" href={`/learn/${lv.id}`} key={lv.id}>
                <div className="head"><span className="num">{lv.id}</span><span className={`pill ${lv.price[0]}`}>{lv.id > 1 && <Lock />}{lv.price[1]}</span></div>
                <span className="eyebrow">{lv.tag.replace(/^Рівень \d · /, '')}</span>
                <h3>{lv.name}</h3><p>{lv.intro}</p>
                <ul>{lv.modules.slice(0, 4).map(m => <li key={m}>{m}</li>)}{lv.modules.length > 4 && <li>і ще {lv.modules.length - 4}</li>}</ul>
                <div className="meta"><span>{lv.modules.length} модулів · {ls.length} уроків</span></div>
              </a>
            );
          })}
        </div>
        {(() => { const lv = LEVELS[3]; if (!lv) return null; const ls = lessons.filter(l => l.level === lv.id); return (
          <a className="lv horeca" href={`/learn/${lv.id}`}>
            <div>
              <div className="eyebrow">Окремо · для тих, хто працює з вином</div>
              <h3>{lv.name}</h3>
              <p>{lv.intro}</p>
            </div>
            <div className="side">
              <ul>{lv.modules.map(m => <li key={m}>{m}</li>)}</ul>
              <div className="meta"><span className={`pill ${lv.price[0]}`}><Lock />{lv.price[1]}</span><span>{lv.modules.length} модулів · {ls.length} уроків</span></div>
            </div>
          </a>); })()}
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
