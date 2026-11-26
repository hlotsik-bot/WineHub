'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { supabase } from '@/lib/supabase';

/** Top tabs. "Адмінка" appears only in a browser where an admin is signed in. */
export default function Nav() {
  const p = usePathname() || '/';
  const [admin, setAdmin] = useState(false);
  useEffect(() => {
    const sb = supabase(); if (!sb) return;
    const check = () => sb.auth.getSession().then(({ data }) => {
      if (!data.session) return setAdmin(false);
      sb.rpc('is_admin').then(({ data: ok }) => setAdmin(!!ok));
    });
    check();
    const { data: sub } = sb.auth.onAuthStateChange(() => { check(); });
    return () => sub.subscription.unsubscribe();
  }, []);
  const atlas = p.startsWith('/atlas'), adm = p.startsWith('/admin');
  return (
    <nav className="tabs" aria-label="Розділи">
      <a href="/" aria-current={!atlas && !adm ? 'page' : undefined}>Навчання</a>
      <a href="/atlas" aria-current={atlas ? 'page' : undefined}>Атлас</a>
      {admin && <a href="/admin" aria-current={adm ? 'page' : undefined}>Адмінка</a>}
    </nav>
  );
}
