'use client';
import { usePathname } from 'next/navigation';

export default function Nav() {
  const p = usePathname() || '/';
  const atlas = p.startsWith('/atlas');
  return (
    <nav className="tabs" aria-label="Розділи">
      <a href="/" aria-current={!atlas && !p.startsWith('/admin') ? 'page' : undefined}>Навчання</a>
      <a href="/atlas" aria-current={atlas ? 'page' : undefined}>Атлас</a>
    </nav>
  );
}
