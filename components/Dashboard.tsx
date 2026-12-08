"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES } from "@/convex/lib/constants";
import ToolForm from "./ToolForm";
import { ActivityLine, Chip, statusTone, useAction } from "./ui";

type Tab = "browse" | "listings" | "requests" | "incoming";

export default function Dashboard() {
  const syncMe = useMutation(api.users.syncMe);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("browse");

  useEffect(() => {
    syncMe().then(() => setReady(true), () => setReady(false));
  }, [syncMe]);

  if (!ready) return <p className="empty">Setting up your account…</p>;

  const tabs: Array<[Tab, string]> = [
    ["browse", "Browse tools"],
    ["listings", "My listings"],
    ["requests", "My requests"],
    ["incoming", "Incoming requests"],
  ];
  return (
    <>
      <nav className="tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="tabpanel" key={tab}>
      {tab === "browse" && <Browse />}
      {tab === "listings" && <Listings />}
      {tab === "requests" && <MyRequests />}
      {tab === "incoming" && <Incoming />}
      </div>
    </>
  );
}

function Browse() {
  const [category, setCategory] = useState("");
  const tools = useQuery(api.tools.listAll, category ? { category } : {});
  const request = useMutation(api.loans.request);
  const remove = useMutation(api.tools.remove);
  const { run, error } = useAction();
  const [openId, setOpenId] = useState<string | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  return (
    <>
      <div className="toolbar">
        <label>
          Category
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {tools === undefined ? <p className="empty">Loading…</p> : tools.length === 0 ? (
        <p className="empty">No tools match.</p>
      ) : (
        <ul className="list">
          {tools.map((t) => (
            <li key={t.id} className="item">
              <div className="body">
                <div className="title">{t.name} <Chip>{t.category}</Chip> <Chip tone={statusTone(t.status)}>{t.status === "on_loan" ? "On loan" : "Available"}</Chip></div>
                <div className="meta">
                  {t.condition} · {t.isMine ? "yours" : t.ownerName}
                  {t.ownerTrusted && " ✓ Trusted lender"}
                  {t.description && ` — ${t.description}`}
                </div>
                {openId === t.id && (
                  <form
                    className="toolbar"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const ok = await run(() => request({ toolId: t.id as Id<"tools">, startDate: start, endDate: end }));
                      if (ok) setOpenId(null);
                    }}
                  >
                    <input type="date" value={start} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setStart(e.target.value)} required aria-label="Start date" />
                    <input type="date" value={end} min={start || new Date().toISOString().slice(0, 10)} onChange={(e) => setEnd(e.target.value)} required aria-label="End date" />
                    <button className="btn small">Send request</button>
                  </form>
                )}
              </div>
              <div className="actions">
                {!t.isMine && (
                  <button className="btn small secondary" onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    Request to borrow
                  </button>
                )}
                {t.canRemove && !t.isMine && (
                  <button className="btn small danger" onClick={() => run(() => remove({ toolId: t.id as Id<"tools"> }))}>
                    Remove (admin)
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Listings() {
  const tools = useQuery(api.tools.myListings, {});
  const remove = useMutation(api.tools.remove);
  const { run, error } = useAction();
  return (
    <>
      <ToolForm />
      {error && <div className="error" role="alert">{error}</div>}
      {tools === undefined ? <p className="empty">Loading…</p> : tools.length === 0 ? (
        <p className="empty">You haven&apos;t listed anything yet.</p>
      ) : (
        <ul className="list">
          {tools.map((t) => (
            <li key={t.id} className="item">
              <div className="body">
                <div className="title">{t.name} <Chip>{t.category}</Chip> <Chip tone={statusTone(t.status)}>{t.status === "on_loan" ? "On loan" : "Available"}</Chip></div>
                <div className="meta">{t.condition}{t.description && ` — ${t.description}`}</div>
              </div>
              <div className="actions">
                <button className="btn small danger" onClick={() => run(() => remove({ toolId: t.id as Id<"tools"> }))}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function MyRequests() {
  const loans = useQuery(api.loans.myRequests, {});
  const cancel = useMutation(api.loans.cancel);
  const { run, error } = useAction();
  if (loans === undefined) return <p className="empty">Loading…</p>;
  if (loans.length === 0) return <p className="empty">You haven&apos;t requested anything yet.</p>;
  return (
    <>
      {error && <div className="error" role="alert">{error}</div>}
      <ul className="list">
        {loans.map((l) => (
          <li key={l.id} className="item">
            <div className="body">
              <div className="title">{l.toolName} <Chip tone={statusTone(l.status)}>{l.status}</Chip> {l.overdue && <Chip tone="bad">overdue</Chip>}</div>
              <div className="meta">{l.startDate} → {l.endDate} · from {l.counterpartyName}</div>
              <ActivityLine events={l.activity} />
            </div>
            {l.status === "pending" && (
              <div className="actions">
                <button className="btn small secondary" onClick={() => run(() => cancel({ loanId: l.id }))}>Cancel</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

function Incoming() {
  const loans = useQuery(api.loans.incoming, {});
  const respond = useMutation(api.loans.respond);
  const markReturned = useMutation(api.loans.markReturned);
  const { run, error } = useAction();
  if (loans === undefined) return <p className="empty">Loading…</p>;
  if (loans.length === 0) return <p className="empty">No requests for your tools yet.</p>;
  return (
    <>
      {error && <div className="error" role="alert">{error}</div>}
      <ul className="list">
        {loans.map((l) => (
          <li key={l.id} className="item">
            <div className="body">
              <div className="title">{l.toolName} <Chip tone={statusTone(l.status)}>{l.status}</Chip> {l.overdue && <Chip tone="bad">overdue</Chip>}</div>
              <div className="meta">{l.startDate} → {l.endDate} · requested by {l.counterpartyName}</div>
              <ActivityLine events={l.activity} />
            </div>
            <div className="actions">
              {l.status === "pending" && (
                <>
                  <button className="btn small" onClick={() => run(() => respond({ loanId: l.id, decision: "approved" }))}>Approve</button>
                  <button className="btn small secondary" onClick={() => run(() => respond({ loanId: l.id, decision: "declined" }))}>Decline</button>
                </>
              )}
              {l.status === "approved" && (
                <button className="btn small" onClick={() => run(() => markReturned({ loanId: l.id }))}>Mark returned</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
