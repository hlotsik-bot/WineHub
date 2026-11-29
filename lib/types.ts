export type Wine = {
  id?: string; name: string; type?: string; style?: string; grapes?: string; story?: string;
  body?: number; acid?: number; tannin?: number; notes?: string[]; pair?: string; temp?: string; age?: string;
};
export type Producer = { id: string; name: string; place?: string; founded?: string | null; story?: string; wines: Wine[]; ll?: [number, number] | null; zone?: string | null };
export type Cru = { t: string; items: string[] };
export type Zone = {
  id: string; n: string; s?: string; i?: string; g?: string[]; crus?: Cru[]; approx?: boolean; b?: 'o' | 'c' | 'u';
  geo?: any; bb?: [[number, number], [number, number]]; k?: Zone[]; p?: Producer[];
};
export type Country = {
  code: string; worldId: string; bbox: [[number, number], [number, number]]; name: string; kind: string;
  intro: string; grapes: string[]; crus?: Cru[]; zones: number; producers: number;
};
export type Level = { id: number; plan: string; name: string; price: [string, string]; tag: string; lock?: string; note?: string; intro: string; outcome: string; modules: string[] };
export type QuizItem = { q: string; o: string[]; a: number; why: string };
export type Lesson = {
  id: string; level: number; module: string; ord: number; title: string; minutes: number | null;
  lead: string; body: string; quiz: QuizItem[]; zone_ids: string[]; published: boolean;
};
