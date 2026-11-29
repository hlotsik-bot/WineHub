'use client';
// The wine atlas on MapLibre: a globe with wine countries; zones split into smaller zones as you zoom in,
// and a producer pin opens a drawer with its wines. Borders come from static files, editable text from Supabase.
import maplibregl, { Map as MLMap, GeoJSONSource } from 'maplibre-gl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { Country, Lesson, Producer, Wine, Zone } from '@/lib/types';
import { plural } from './ui';

const KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY || '';
const OPEN_PX = 170, PIN_PX = 140;

type Node = Omit<Zone, 'k' | 'p'> & { depth: number; country: string; parent: Node | null; k: Node[]; p: Producer[]; openz: number; minz: number; pinz: number; loaded?: boolean };

const BOUNDS = {
  o: 'Межі офіційні',
  c: 'Межі зібрані з кордонів громад, що входять до зони: близькі до офіційних, але можуть відрізнятися в деталях.',
  u: 'Межі умовні: показують, де приблизно роблять вино, а не точні офіційні кордони.',
} as const;
const SOURCE: Record<string, string> = {
  us: 'реєстр американських виноробних зон (AVA, UC Davis)',
  fr: 'делімітація ділянок AOC від INAO, спрощена для карти',
  au: 'межі географічних зазначень (GI) від Wine Australia',
};

/** Map zoom at which a box of the given size spans `px` pixels (Web Mercator, 512 px tiles). */
function zoomFor(bb: [[number, number], [number, number]], px: number) {
  const lat = (bb[0][1] + bb[1][1]) / 2;
  const size = Math.max(bb[1][0] - bb[0][0], (bb[1][1] - bb[0][1]) / Math.max(Math.cos((lat * Math.PI) / 180), 0.2));
  return Math.log2((px * 360) / (512 * Math.max(size, 1e-4)));
}
/** A point for the zone name: the vertex average of the largest ring, good enough for labels. */
function labelPoint(geo: any, bb: any): [number, number] {
  let best: number[][] | null = null, bestA = -1;
  for (const poly of geo?.coordinates || []) {
    const r = poly[0]; let a = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
    if (Math.abs(a) > bestA) { bestA = Math.abs(a); best = r; }
  }
  if (!best) return [(bb[0][0] + bb[1][0]) / 2, (bb[0][1] + bb[1][1]) / 2];
  let x = 0, y = 0; for (const p of best) { x += p[0]; y += p[1]; }
  return [x / best.length, y / best.length];
}
/** Douglas–Peucker: river names need smooth lines, the drawn rivers are too wiggly for text to follow. */
function simplifyLine(pts: number[][], tol: number): number[][] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]]; let idx = 0, max = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i], dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / (Math.hypot(dx, dy) || 1);
    if (d > max) { max = d; idx = i; }
  }
  return max > tol ? [...simplifyLine(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplifyLine(pts.slice(idx), tol)] : [a, b];
}
function css(name: string) { return getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim(); }
const TY: Record<string, [string, string]> = {
  red: ['Червоне', 'var(--red)'], white: ['Біле', 'var(--white)'], rose: ['Рожеве', 'var(--rose)'], orange: ['Бурштинове', 'var(--sweet)'],
  sparkling: ['Ігристе', 'var(--spark)'], spark: ['Ігристе', 'var(--spark)'], sweet: ['Солодке', 'var(--sweet)'], fortified: ['Кріплене', 'var(--sweet)'],
};
const Scale = ({ n }: { n?: number }) => (
  <span className="scale" aria-label={`${n || 0} з 5`}>{[1, 2, 3, 4, 5].map(i => <i key={i} className={i <= (n || 0) ? 'on' : ''} />)}</span>
);

export default function Atlas({ index, lessons, initialZone }: { index: Country[]; lessons: Lesson[]; initialZone?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const roots = useMemo<Node[]>(() => index.map(c => ({
    id: c.code, n: c.name, s: c.kind, i: c.intro, g: c.grapes, crus: c.crus, bb: c.bbox, depth: 0, country: c.code, parent: null, k: [], p: [],
    openz: zoomFor(c.bbox, OPEN_PX), minz: 0, pinz: zoomFor(c.bbox, PIN_PX),
  })), [index]);
  const byId = useRef(new Map<string, Node>());
  const [sel, setSel] = useState<Node | null>(null);
  const [prod, setProd] = useState<Producer | null>(null);
  const [introOpen, setIntroOpen] = useState(false);
  const [relief, setRelief] = useState(false);
  const [terrain3d, setTerrain3d] = useState(false);
  const [, force] = useState(0);
  const selRef = useRef<Node | null>(null); selRef.current = sel;

  // ---------- data ----------
  const loading = useRef(new Map<string, Promise<void>>());
  const loadCountry = useCallback((root: Node) => {
    if (root.loaded) return Promise.resolve();
    if (loading.current.has(root.id)) return loading.current.get(root.id)!;
    const p = (async () => {
      const data: Zone = await fetch(`/data/${root.id}.json`).then(r => r.json());
      const build = (z: Zone, parent: Node, depth: number): Node => {
        const n: Node = { ...z, depth, country: root.id, parent, k: [], p: z.p || [], openz: 99, minz: parent.depth === 0 ? Math.max(2.2, parent.openz - 0.2) : parent.openz, pinz: 99 };
        if (z.bb) { n.openz = (z.k && z.k.length) ? zoomFor(z.bb, OPEN_PX) : 99; n.pinz = zoomFor(z.bb, PIN_PX); }
        n.k = (z.k || []).map(ch => build(ch, n, depth + 1));
        byId.current.set(n.id, n);
        return n;
      };
      root.k = (data.k || []).map(z => build(z, root, 1));
      root.p = data.p || [];
      byId.current.set(root.id, root);
      root.loaded = true;
      pushData();
      force(x => x + 1);
      // show the bundled content at once, then swap in the edited text from the database when it arrives
      overlayFromDb(root).then(changed => { if (changed) { pushData(); setSel(s => (s ? byId.current.get(s.id) || s : s)); force(x => x + 1); } });
    })();
    loading.current.set(root.id, p);
    return p;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Replace the bundled text and producers with what is in Supabase, when the database is filled. */
  async function overlayFromDb(root: Node): Promise<boolean> {
    const sb = supabase(); if (!sb) return false;
    let changed = false;
    try {
      const [zr, pr] = await Promise.all([
        sb.from('zones').select('id,name,kind,intro,grapes,crus,approx').eq('country', root.id),
        sb.from('producers').select('id,zone_id,name,place,founded,story,lon,lat,ord,wines(*)').eq('country', root.id).order('ord'),
      ]);
      if (!zr.error && zr.data?.length) for (const z of zr.data) {
        const n = byId.current.get(z.id); if (!n) continue;
        n.n = z.name; n.s = z.kind; n.i = z.intro; n.g = z.grapes || []; n.crus = z.crus || undefined; n.approx = z.approx; changed = true;
      }
      if (!pr.error && pr.data?.length) {
        const all = [root, ...[...byId.current.values()].filter(n => n.country === root.id && n.depth > 0)];
        for (const n of all) n.p = [];
        for (const p of pr.data as any[]) {
          const n = byId.current.get(p.zone_id || root.id) || root;
          const wines: Wine[] = (p.wines || []).sort((a: any, b: any) => a.ord - b.ord).map((w: any) => ({ ...w, pair: w.pairing, age: w.aging }));
          n.p.push({ id: p.id, name: p.name, place: p.place, founded: p.founded, story: p.story, wines, ll: p.lon != null && p.lat != null ? [p.lon, p.lat] : null, zone: p.zone_id });
        }
        changed = true;
      }
    } catch { /* offline or not set up yet: keep the bundled content */ }
    return changed;
  }

  /** Flatten every loaded country into map sources. */
  function pushData() {
    const m = map.current; if (!m || !m.getSource('zones')) return;
    const zf: any[] = [], lf: any[] = [], pf: any[] = [];
    for (const root of roots) if (root.loaded) (function walk(n: Node) {
      if (n.depth > 0 && n.geo) {
        const cru = /Гран крю/.test(n.s || '') ? 'gc' : n.s === "Прем'єр крю" ? 'pc' : '';
        const props = { id: n.id, name: n.n, depth: n.depth, minz: n.minz, openz: n.openz, cru, country: n.country };
        zf.push({ type: 'Feature', properties: props, geometry: n.geo });
        lf.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: labelPoint(n.geo, n.bb) } });
      }
      for (const p of n.p) if (p.ll) pf.push({ type: 'Feature', properties: { id: p.id, name: p.name, pinz: n.depth === 0 ? n.openz : n.pinz, zone: n.id, country: n.country }, geometry: { type: 'Point', coordinates: p.ll } });
      n.k.forEach(walk);
    })(root);
    (m.getSource('zones') as GeoJSONSource).setData({ type: 'FeatureCollection', features: zf });
    (m.getSource('zone-labels') as GeoJSONSource).setData({ type: 'FeatureCollection', features: lf });
    (m.getSource('pins') as GeoJSONSource).setData({ type: 'FeatureCollection', features: pf });
    updateFilters();
  }

  /** Level of detail: which zones are filled, outlined or hidden depends on the zoom. */
  function updateFilters() {
    const m = map.current; if (!m || !m.getLayer('zones-fill')) return;
    const z = m.getZoom(), s = selRef.current, cc = s ? s.country : null;
    const inCountry: any = cc ? ['==', ['get', 'country'], cc] : true;
    const visible: any = ['<=', ['get', 'minz'], z];
    const leaf: any = ['all', inCountry, visible, ['>', ['get', 'openz'], z]];
    const open: any = ['all', inCountry, visible, ['<=', ['get', 'openz'], z]];
    m.setFilter('zones-fill', leaf);
    m.setFilter('zones-line', leaf);
    m.setFilter('zones-open', open);
    m.setFilter('zones-hit', ['all', inCountry, visible]);
    m.setFilter('zones-label', leaf);
    m.setFilter('zones-label-open', ['all', open, ['>', ['get', 'openz'], z - 2.5]]);
    m.setFilter('pins', ['all', cc ? ['==', ['get', 'country'], cc] : true, ['<=', ['get', 'pinz'], z]]);
    m.setFilter('pin-labels', ['all', cc ? ['==', ['get', 'country'], cc] : true, ['<=', ['get', 'pinz'], z]]);
    m.setFilter('zones-sel', ['==', ['get', 'id'], s && s.depth > 0 ? s.id : '']);
    const wine = index.map(c => c.worldId);
    m.setFilter('countries-sel', ['==', ['get', 'wid'], s ? index.find(c => c.code === s.country)?.worldId || '' : '']);
    m.setPaintProperty('countries', 'fill-opacity', s ? 0.12 : 0.55);
    m.setFilter('countries', ['in', ['get', 'wid'], ['literal', wine]]);
  }

  // ---------- map ----------
  useEffect(() => {
    if (!box.current || map.current) return;
    const dark = matchMedia('(prefers-color-scheme: dark)').matches;
    const style: any = KEY
      ? `https://api.maptiler.com/maps/dataviz${dark ? '-dark' : ''}/style.json?key=${KEY}`
      : { version: 8, glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf', sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': css('ocean') } }] };
    const m = new maplibregl.Map({ container: box.current, style, center: [15, 40], zoom: 1.6, attributionControl: { compact: true, customAttribution: 'Межі AOC: INAO (Licence Ouverte) · AVA: UC Davis (CC0) · GI Австралії: Wine Australia' }, maxPitch: 75 });
    map.current = m; (window as any).__atlas = m; // handy for debugging in the browser console
    m.on('style.load', async () => {
      try { (m as any).setProjection({ type: 'globe' }); } catch { /* older engines stay flat */ }
      const world = await fetch('/data/world.json').then(r => r.json());
      for (const f of world.features) f.properties = { wid: f.id != null ? String(f.id) : 'none' };
      m.addSource('world', { type: 'geojson', data: world });
      if (!KEY) {
        m.addLayer({ id: 'land', type: 'fill', source: 'world', paint: { 'fill-color': css('land') } });
        m.addLayer({ id: 'land-line', type: 'line', source: 'world', paint: { 'line-color': css('border'), 'line-width': 0.6 } });
        fetch('/data/water.json').then(r => r.json()).then(w => {
          m.addSource('lakes', { type: 'geojson', data: { type: 'FeatureCollection', features: w.lakes.map((l: any) => ({ type: 'Feature', properties: {}, geometry: l.g })) } });
          m.addSource('rivers', { type: 'geojson', data: { type: 'FeatureCollection', features: w.rivers.map((r: any) => ({ type: 'Feature', properties: { s: r.s, z: r.z, n: r.n || '' }, geometry: r.g })) } });
          // smoothed copies of the named rivers, used only to place their names
          m.addSource('river-names', { type: 'geojson', data: { type: 'FeatureCollection', features: w.rivers.filter((r: any) => r.n).map((r: any) => ({ type: 'Feature', properties: { n: r.n, z: r.z }, geometry: { type: 'MultiLineString', coordinates: r.g.coordinates.map((l: number[][]) => simplifyLine(l, 0.04)) } })) } });
          // one label point per named lake (polygon labels would repeat on every tile)
          m.addSource('lake-labels', { type: 'geojson', data: { type: 'FeatureCollection', features: w.lakes.filter((l: any) => l.n).map((l: any) => ({ type: 'Feature', properties: { n: l.n, z: l.z }, geometry: { type: 'Point', coordinates: labelPoint(l.g.type === 'Polygon' ? { coordinates: [l.g.coordinates] } : l.g, [[0, 0], [0, 0]]) } })) } });
          m.addLayer({ id: 'lakes', type: 'fill', source: 'lakes', paint: { 'fill-color': css('water') } }, 'zones-fill');
          m.addLayer({ id: 'rivers', type: 'line', source: 'rivers', filter: ['<=', ['get', 'z'], ['zoom']], paint: { 'line-color': css('river'), 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.6, 9, 2] } } as any, 'zones-fill');
          const water = { 'text-color': css('river-ink'), 'text-halo-color': css('halo'), 'text-halo-width': 1.4 };
          m.addLayer({ id: 'river-labels', type: 'symbol', source: 'river-names', filter: ['<=', ['get', 'z'], ['+', ['zoom'], 0.5]],
            layout: { 'symbol-placement': 'line', 'text-field': ['get', 'n'], 'text-font': ['Open Sans Semibold'], 'text-size': 11.5, 'symbol-spacing': 250, 'text-max-angle': 50, 'text-keep-upright': true, 'text-letter-spacing': 0.04 }, paint: water } as any, 'zones-label');
          m.addLayer({ id: 'lake-labels', type: 'symbol', source: 'lake-labels', filter: ['<=', ['get', 'z'], ['+', ['zoom'], 1.2]],
            layout: { 'text-field': ['get', 'n'], 'text-font': ['Open Sans Semibold'], 'text-size': 11.5, 'text-max-width': 8 }, paint: water } as any, 'zones-label');
        }).catch(() => {});
        // seas and oceans
        fetch('/data/marine.json').then(r => r.json()).then((list: any[]) => {
          m.addSource('marine', { type: 'geojson', data: { type: 'FeatureCollection', features: list.map(s => ({ type: 'Feature', properties: { n: s.n, z: s.z, r: s.r }, geometry: { type: 'Point', coordinates: s.c } })) } });
          m.addLayer({ id: 'marine-labels', type: 'symbol', source: 'marine', filter: ['<=', ['get', 'z'], ['+', ['zoom'], 1.5]],
            layout: { 'text-field': ['get', 'n'], 'text-font': ['Open Sans Semibold'], 'text-size': ['match', ['get', 'r'], 0, 15, 1, 13, 2, 12, 11], 'text-letter-spacing': 0.12, 'text-max-width': 7, 'symbol-sort-key': ['get', 'r'] },
            paint: { 'text-color': css('river-ink'), 'text-opacity': 0.85, 'text-halo-color': css('ocean'), 'text-halo-width': 1 } } as any, 'zones-label');
        }).catch(() => {});
      } else {
        // MapTiler basemap: show its place and water names in Ukrainian where the data has them
        for (const l of m.getStyle().layers || []) {
          if (l.type === 'symbol' && JSON.stringify((l.layout as any)?.['text-field'] || '').includes('name')) {
            try { m.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:uk'], ['get', 'name:latin'], ['get', 'name']]); } catch { /* layer without names */ }
          }
        }
        m.addSource('terrain', { type: 'raster-dem', url: `https://api.maptiler.com/tiles/terrain-rgb-v2/tiles.json?key=${KEY}`, tileSize: 256 });
        m.addLayer({ id: 'hillshade', type: 'hillshade', source: 'terrain', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.35, 'hillshade-shadow-color': css('relief') } });
      }
      const claret = css('claret');
      m.addLayer({ id: 'countries', type: 'fill', source: 'world', filter: ['in', ['get', 'wid'], ['literal', index.map(c => c.worldId)]], paint: { 'fill-color': css('land-wine'), 'fill-opacity': 0.55 } });
      m.addLayer({ id: 'countries-sel', type: 'line', source: 'world', filter: ['==', ['get', 'wid'], ''], paint: { 'line-color': claret, 'line-width': 1.4 } });
      for (const id of ['zones', 'zone-labels', 'pins']) m.addSource(id, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
      const font = KEY ? ['Noto Sans Regular'] : ['Open Sans Semibold'];
      const fontB = KEY ? ['Noto Sans Bold'] : ['Open Sans Semibold'];
      m.addLayer({ id: 'zones-hit', type: 'fill', source: 'zones', paint: { 'fill-color': claret, 'fill-opacity': 0.01 } });
      m.addLayer({ id: 'zones-fill', type: 'fill', source: 'zones', paint: { 'fill-color': claret, 'fill-opacity': ['match', ['get', 'cru'], 'gc', 0.55, 'pc', 0.32, 0.26] } });
      m.addLayer({ id: 'zones-line', type: 'line', source: 'zones', paint: { 'line-color': claret, 'line-width': 0.9 } });
      m.addLayer({ id: 'zones-open', type: 'line', source: 'zones', paint: { 'line-color': claret, 'line-width': 1.8 } });
      m.addLayer({ id: 'zones-sel', type: 'line', source: 'zones', paint: { 'line-color': css('vine'), 'line-width': 2.6 } });
      m.addLayer({ id: 'pins', type: 'circle', source: 'pins', paint: { 'circle-radius': 5, 'circle-color': claret, 'circle-stroke-color': css('surface'), 'circle-stroke-width': 1.6 } });
      const halo = { 'text-halo-color': css('halo'), 'text-halo-width': 1.6 };
      m.addLayer({ id: 'zones-label', type: 'symbol', source: 'zone-labels', layout: { 'text-field': ['get', 'name'], 'text-font': font, 'text-size': 12.5, 'text-max-width': 9 }, paint: { 'text-color': claret, ...halo } });
      m.addLayer({ id: 'zones-label-open', type: 'symbol', source: 'zone-labels', layout: { 'text-field': ['upcase', ['get', 'name']], 'text-font': fontB, 'text-size': 11, 'text-letter-spacing': 0.08, 'text-max-width': 12 }, paint: { 'text-color': css('muted'), ...halo } });
      m.addLayer({ id: 'pin-labels', type: 'symbol', source: 'pins', layout: { 'text-field': ['get', 'name'], 'text-font': fontB, 'text-size': 12, 'text-anchor': 'left', 'text-offset': [0.8, 0], 'text-optional': true }, paint: { 'text-color': css('ink'), ...halo } });
      pushData();
      if (initialZone) openId(initialZone);
    });
    m.on('zoom', updateFilters);
    m.on('moveend', () => { // load the country under the screen centre once zoomed in
      if (m.getZoom() < 3.5) return;
      const c = m.getCenter();
      for (const r of roots) if (!r.loaded && c.lng > r.bb![0][0] && c.lng < r.bb![1][0] && c.lat > r.bb![0][1] && c.lat < r.bb![1][1]) loadCountry(r).catch(() => {});
    });
    m.on('click', e => {
      // a pin is tiny, so accept taps around it and on its name label too; the nearest pin wins
      const T = 12, { x, y } = e.point;
      const pins = m.queryRenderedFeatures([[x - T, y - T], [x + T, y + T]], { layers: ['pins', 'pin-labels'] });
      if (pins.length) {
        const dist = (f: any) => { const q = m.project(f.geometry.coordinates); return Math.hypot(q.x - x, q.y - y); };
        const pin = pins.reduce((a, b) => (dist(b) < dist(a) ? b : a));
        const z = byId.current.get(pin.properties.zone as string); const p = z?.p.find(v => v.id === pin.properties.id);
        if (p) { setProd(p); return; }
      }
      const zs = m.queryRenderedFeatures(e.point, { layers: ['zones-hit'] });
      if (zs.length) { const f = zs.reduce((a, b) => ((b.properties.depth as number) > (a.properties.depth as number) ? b : a)); const n = byId.current.get(f.properties.id as string); if (n) { select(n); return; } }
      const c = m.queryRenderedFeatures(e.point, { layers: ['countries'] })[0];
      if (c) { const r = roots.find(x => index.find(i => i.code === x.id)?.worldId === c.properties.wid); if (r) select(r); }
    });
    for (const l of ['pins', 'pin-labels', 'zones-hit', 'countries']) {
      m.on('mouseenter', l, () => { m.getCanvas().style.cursor = 'pointer'; });
      m.on('mouseleave', l, () => { m.getCanvas().style.cursor = ''; });
    }
    return () => { m.remove(); map.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { updateFilters(); setIntroOpen(false); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps

  function fit(n: Node) {
    const m = map.current; if (!m || !n.bb) return;
    const wide = window.innerWidth >= 760;
    m.fitBounds(n.bb as any, { padding: { top: 70, bottom: wide ? 70 : 260, left: wide ? 420 : 30, right: wide ? 70 : 30 }, duration: 1400, essential: true });
  }
  async function select(n: Node | null) {
    setProd(null);
    if (!n) { setSel(null); map.current?.flyTo({ center: [15, 40], zoom: 1.6, pitch: 0, duration: 1400 }); return; }
    const root = roots.find(r => r.id === n.country)!;
    setSel(n);
    if (!root.loaded) { fit(root); await loadCountry(root).catch(() => {}); n = byId.current.get(n.id) || n; setSel(n); }
    fit(n);
  }
  async function openId(id: string) {
    const root = roots.find(r => r.id === id.split('.')[0]); if (!root) return;
    await loadCountry(root).catch(() => {});
    const n = byId.current.get(id); if (n) select(n);
  }

  // terrain controls
  useEffect(() => { const m = map.current; if (m?.getLayer('hillshade')) m.setLayoutProperty('hillshade', 'visibility', relief ? 'visible' : 'none'); }, [relief]);
  useEffect(() => {
    const m = map.current; if (!m || !KEY || !m.getSource('terrain')) return;
    if (terrain3d) { m.setTerrain({ source: 'terrain', exaggeration: 1.4 }); m.easeTo({ pitch: 60, duration: 900 }); }
    else { m.setTerrain(null as any); m.easeTo({ pitch: 0, duration: 900 }); }
  }, [terrain3d]);

  // ---------- UI ----------
  const trail: Node[] = []; for (let n = sel; n; n = n.parent) trail.unshift(n);
  const allP = (n: Node): number => n.p.length + n.k.reduce((a, c) => a + allP(c), 0);
  const zoneLessons = sel ? lessons.filter(l => l.zone_ids?.some(z => trail.some(t => t.id === z))) : [];
  const hint = !sel ? null : sel.depth === 0 && !sel.loaded ? 'Завантажую регіони…'
    : sel.k.length ? `Натисни на зону · ${plural(sel.k.length, 'зона', 'зони', 'зон')} всередині`
    : allP(sel) ? `Натисни на виробника · ${plural(allP(sel), 'виробник', 'виробники', 'виробників')}` : 'Виробників тут ще не додано';

  return (
    <div id="app">
      <div ref={box} id="globe" style={{ position: 'absolute', inset: 0 }} />
      <div className="top"><div className="float brand"><nav className="crumbs" aria-label="Шлях">
        {[null, ...trail].map((n, i, arr) => (
          <span key={n ? n.id : 'w'} style={{ display: 'contents' }}>
            {i > 0 && <span className="sep">›</span>}
            {i === arr.length - 1 ? <span className="cur">{n ? n.n : 'Світ'}</span> : <button onClick={() => select(n)}>{n ? n.n : 'Світ'}</button>}
          </span>
        ))}
      </nav></div></div>

      <div className="float place" hidden={!!prod && typeof window !== 'undefined' && window.innerWidth < 760}>
        {!sel ? (
          <><div className="k">Винна карта світу</div><div className="hint"><i />Обертай глобус і натисни на виділену країну</div></>
        ) : (
          <>
            <div className="k">{sel.s}{sel.parent ? ` · ${sel.parent.n}` : ''}</div>
            <div className="n">{sel.n}</div>
            {sel.i && <div className={`intro${introOpen ? ' open' : ''}`} role="button" tabIndex={0} aria-expanded={introOpen} onClick={() => setIntroOpen(!introOpen)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setIntroOpen(!introOpen); } }}>{sel.i}</div>}
            {!!sel.g?.length && <div className="chips">{sel.g.map(x => <span className="chip" key={x}>{x}</span>)}</div>}
            {(sel.crus || []).map(cr => (
              <details className="crus" key={cr.t} open={cr.items.length <= 8}><summary>{cr.t} <span>{cr.items.length}</span></summary><div className="crl">{cr.items.map(x => <span key={x}>{x}</span>)}</div></details>
            ))}
            {sel.k.length > 0 && <div className="kids">{sel.k.map(ch => <button type="button" key={ch.id} onClick={() => select(ch)}>{ch.n}</button>)}</div>}
            {sel.k.length === 0 && sel.p.length > 0 && <div className="kids">{sel.p.map(p => <button type="button" key={p.id} onClick={() => setProd(p)}>{p.name}</button>)}</div>}
            <div className="hint"><i />{hint}</div>
            {sel.depth > 0 && <div className="t note">{sel.b === 'o' ? `${BOUNDS.o}: ${SOURCE[sel.country] || 'за офіційним реєстром'}.` : BOUNDS[sel.b || 'u']}</div>}
            {zoneLessons.length > 0 && (
              <div className="learn"><div className="k">Вивчити</div>
                {zoneLessons.map(l => l.published
                  ? <a key={l.id} href={`/learn/${l.level}/${l.id}`}><span className="lvb">Р{l.level}</span><span className="lt">{l.title}</span><span className="s">урок →</span></a>
                  : <div key={l.id} className="row"><span className="lvb">Р{l.level}</span><span className="lt">{l.title}</span><span className="s">скоро</span></div>)}
              </div>
            )}
          </>
        )}
      </div>

      <div className="float zoom">
        <button aria-label="Наблизити" onClick={() => map.current?.zoomIn()}><svg viewBox="0 0 20 20"><path d="M10 4v12M4 10h12" /></svg></button>
        <button aria-label="Віддалити" onClick={() => map.current?.zoomOut()}><svg viewBox="0 0 20 20"><path d="M4 10h12" /></svg></button>
        {KEY && <button aria-label="Рельєф" title="Рельєф" aria-pressed={relief} onClick={() => setRelief(!relief)}><svg viewBox="0 0 20 20"><path d="M2 16l5-8 3 4 2.5-3L18 16z" /></svg></button>}
        {KEY && <button aria-label="3D" title="3D-рельєф" aria-pressed={terrain3d} onClick={() => setTerrain3d(!terrain3d)} style={{ fontSize: 12, fontWeight: 600 }}>3D</button>}
        <button aria-label="Увесь світ" onClick={() => select(null)}><svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c2.5 2.2 2.5 11.8 0 14M10 3c-2.5 2.2-2.5 11.8 0 14" /></svg></button>
      </div>

      <aside id="drawer" className={prod ? 'open' : ''} aria-hidden={!prod}>
        {prod && (
          <>
            <div className="dhead"><div><h2>{prod.name}</h2><div className="dmeta">{[prod.place, prod.founded ? `з ${prod.founded}` : ''].filter(Boolean).join(' · ')}</div></div>
              <button className="x" aria-label="Закрити" onClick={() => setProd(null)}>×</button></div>
            <div className="dbody">
              {prod.story && <p className="dstory">{prod.story}</p>}
              {prod.wines?.length > 0 && <div className="lbl">Вина</div>}
              {(prod.wines || []).map((w, i) => {
                const ty = TY[w.type || ''] || [w.type || '', 'var(--muted)'];
                return (
                  <div className="wine" key={w.id || i}>
                    <div className="whead"><span className="swatch" style={{ background: ty[1] }} /><div><h3 className="wname">{w.name}</h3><div className="wtype">{[ty[0], w.style, w.grapes].filter(Boolean).join(' · ')}</div></div></div>
                    {w.story && <p className="wstory">{w.story}</p>}
                    <div className="profile"><span>Тіло</span><Scale n={w.body} /><span>Кислотність</span><Scale n={w.acid} />{(w.tannin || 0) > 0 && <><span>Таніни</span><Scale n={w.tannin} /></>}</div>
                    {!!w.notes?.length && <div className="notes">{w.notes.map(x => <span key={x}>{x}</span>)}</div>}
                    <div className="facts">
                      {w.pair && <div className="fact"><div className="k">До страв</div><div className="v">{w.pair}</div></div>}
                      {w.temp && <div className="fact"><div className="k">Подача</div><div className="v">{w.temp}</div></div>}
                      {w.age && <div className="fact"><div className="k">Потенціал</div><div className="v">{w.age}</div></div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
