// Learning content: read from Supabase when it is set up and filled, otherwise from the bundled curriculum.
import curriculum from './curriculum.json';
import { supabase } from './supabase';
import type { Lesson, Level } from './types';

export const LEVELS = curriculum.levels as Level[];
export const LEVEL_NAME: Record<number, string> = Object.fromEntries(LEVELS.map(l => [l.id, l.name]));
const STATIC = curriculum.lessons as Lesson[];

export async function getLessons(level?: number): Promise<Lesson[]> {
  const sb = supabase();
  if (sb) {
    let q = sb.from('lessons').select('*').order('level').order('ord');
    if (level) q = q.eq('level', level);
    const { data, error } = await q;
    if (!error && data && data.length) return data as Lesson[];
  }
  return STATIC.filter(l => !level || l.level === level);
}

export async function getLesson(id: string): Promise<Lesson | null> {
  const sb = supabase();
  if (sb) {
    const { data, error } = await sb.from('lessons').select('*').eq('id', id).maybeSingle();
    if (!error && data) return data as Lesson;
  }
  return STATIC.find(l => l.id === id) || null;
}
