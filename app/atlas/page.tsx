import Atlas from '@/components/Atlas';
import { getLessons } from '@/lib/content';
import index from '@/public/data/index.json';
import type { Country } from '@/lib/types';

export const revalidate = 60;
export const metadata = { title: 'Атлас вина · Винний хаб' };

export default async function AtlasPage({ searchParams }: { searchParams: Promise<{ zone?: string }> }) {
  const { zone } = await searchParams;
  const lessons = (await getLessons()).filter(l => l.zone_ids?.length);
  return <div className="view" id="view-atlas"><Atlas index={index as unknown as Country[]} lessons={lessons} initialZone={zone} /></div>;
}
