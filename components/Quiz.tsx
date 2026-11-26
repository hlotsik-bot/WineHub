'use client';
import { useEffect, useState } from 'react';
import type { QuizItem } from '@/lib/types';

const KEY = 'winehub:progress';
function load(): Record<string, number> { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } }
function save(v: Record<string, number>) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private mode */ } }

export default function Quiz({ id, items, levelHref }: { id: string; items: QuizItem[]; levelHref: string }) {
  const [ans, setAns] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  useEffect(() => { setDone(load()[id] !== undefined); }, [id]);
  const n = Object.keys(ans).length, ok = Object.entries(ans).filter(([i, j]) => items[+i].a === j).length;
  useEffect(() => { if (n === items.length) { const p = load(); p[id] = ok; save(p); setDone(true); } }, [n, ok, id, items.length]);
  return (
    <>
      <div className="quiz">
        {items.map((q, i) => (
          <div className="q" key={i}>
            <p className="qt">{i + 1}. {q.q}</p>
            <div className="opts">
              {q.o.map((o, j) => {
                const a = ans[i]; const cls = a === undefined ? '' : j === q.a ? 'right' : j === a ? 'wrong' : '';
                return <button key={j} className={`opt ${cls}`} disabled={a !== undefined} onClick={() => setAns({ ...ans, [i]: j })}>{o}</button>;
              })}
            </div>
            {ans[i] !== undefined && <p className="why">{ans[i] === q.a ? 'Правильно. ' : 'Не зовсім. '}{q.why}</p>}
          </div>
        ))}
      </div>
      <div className="finish">
        {n < items.length ? (
          <><span className="score">Відповідей: {n} з {items.length}</span><p style={{ margin: 0 }}>{done ? 'Цей урок ти вже проходив. Можна пройти тест ще раз.' : 'Дай відповідь на всі питання, щоб завершити урок.'}</p></>
        ) : (
          <>
            <div className="badge"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" fill="var(--vine)" /><path d="M16 27l7 7 13-15" fill="none" stroke="var(--surface)" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <div><b>Урок пройдено</b><span className="score">Правильних відповідей: {ok} з {items.length}</span></div></div>
            <div className="row"><a className="btn" href={levelHref}>До програми рівня</a></div>
          </>
        )}
      </div>
    </>
  );
}
