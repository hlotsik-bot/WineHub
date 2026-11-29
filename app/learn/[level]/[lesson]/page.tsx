import { notFound } from 'next/navigation';
import { marked } from 'marked';
import { getLesson, LEVEL_NAME } from '@/lib/content';
import Quiz from '@/components/Quiz';

export const revalidate = 60;

export default async function LessonPage({ params }: { params: Promise<{ level: string; lesson: string }> }) {
  const { level, lesson } = await params;
  const l = await getLesson(lesson);
  if (!l || String(l.level) !== level || !l.published) notFound();
  const html = await marked.parse(l.body || '');
  return (
    <div className="view"><div className="page narrow lesson">
      <div className="crumb"><a href="/">Навчання</a><span>›</span><a href={`/learn/${l.level}`}>{LEVEL_NAME[l.level] || `Етап ${l.level}`}</a><span>›</span><span>{l.module}</span></div>
      <h1>{l.title}</h1>
      <div className="lmeta"><span className="pill free">{LEVEL_NAME[l.level] || `Етап ${l.level}`}</span>{l.minutes && <><span>·</span><span>{l.minutes} хвилин</span></>}</div>
      {l.lead && <p className="lead">{l.lead}</p>}
      {l.zone_ids?.length > 0 && <p><a className="btn ghost" href={`/atlas?zone=${encodeURIComponent(l.zone_ids[0])}`}>Відкрити в атласі</a></p>}
      <div className="md" dangerouslySetInnerHTML={{ __html: html }} />
      {l.quiz?.length > 0 && <><h2>Тест</h2><Quiz id={l.id} items={l.quiz} levelHref={`/learn/${l.level}`} /></>}
    </div></div>
  );
}
