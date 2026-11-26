export const Lock = () => (
  <svg className="lock" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="5.5" width="8" height="5.5" rx="1.2" /><path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" /></svg>
);
export const Glass = ({ level }: { level: number }) => (
  <svg viewBox="0 0 30 46" aria-hidden="true">
    <path d="M5 2h20c0 9-2 17-10 18C7 19 5 11 5 2z" fill="none" stroke="var(--ink)" strokeWidth="1.4" />
    <clipPath id={`g${level}`}><path d="M5 2h20c0 9-2 17-10 18C7 19 5 11 5 2z" /></clipPath>
    <rect x="0" y={20 - level * 5} width="30" height={level * 5} fill="var(--claret)" clipPath={`url(#g${level})`} />
    <path d="M15 20v20M8 44h14" stroke="var(--ink)" strokeWidth="1.4" fill="none" />
  </svg>
);
export function plural(n: number, one: string, few: string, many: string) {
  const m10 = n % 10, m100 = n % 100;
  return `${n} ${m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many}`;
}
