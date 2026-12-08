"use client";

import ScrollRing from "./ScrollRing";

export type Stat = { value: number | string; label: string };

/** Green banner shared by dashboard and admin: big title, stat numbers, the closing ring. */
export default function PageHero({ title, sub, stats }: { title: string; sub: string; stats: Stat[] }) {
  return (
    <section className="field page-hero">
      <ScrollRing />
      <div className="wide">
        <h1>
          <span className="line"><span style={{ "--i": 0 } as React.CSSProperties}>{title}</span></span>
        </h1>
        <p className="lede-sm">{sub}</p>
        <dl className="stats">
          {stats.map((s) => (
            <div key={s.label}>
              <dd>{s.value}</dd>
              <dt>{s.label}</dt>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
