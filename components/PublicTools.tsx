"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

/** Public list: name + category only (from the public Convex query). */
export default function PublicTools() {
  const tools = useQuery(api.tools.listPublic, {});
  const [cat, setCat] = useState<string | null>(null);
  const cats = useMemo(() => Array.from(new Set((tools ?? []).map((t) => t.category))).sort(), [tools]);
  const shown = (tools ?? []).filter((t) => !cat || t.category === cat);

  if (tools === undefined) return <p className="empty">Loading the shelf…</p>;
  if (tools.length === 0) return <p className="empty">Nothing is listed yet. Sign in and list the first tool.</p>;
  return (
    <>
      <div className="filters" role="group" aria-label="Filter by category">
        <button className="pill" aria-pressed={cat === null} onClick={() => setCat(null)}>
          All {tools.length}
        </button>
        {cats.map((c) => (
          <button key={c} className="pill" aria-pressed={cat === c} onClick={() => setCat(cat === c ? null : c)}>
            {c} {tools.filter((t) => t.category === c).length}
          </button>
        ))}
      </div>
      <ul className="shelf">
        {shown.map((t) => (
          <li key={t.id}>
            <span className="name">{t.name}</span>
            <span className="cat">{t.category}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
