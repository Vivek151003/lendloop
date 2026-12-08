"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { CATEGORIES } from "@/convex/lib/constants";
import PageHero from "./PageHero";
import ToolForm from "./ToolForm";
import { ActivityLine, Chip, EmptyBlock, dayCount, shortDate, statusTone, useAction } from "./ui";

type Tab = "browse" | "listings" | "requests" | "incoming";

const BAR: Record<string, string> = {
  pending: "var(--accent)",
  approved: "#3f9d6a",
  returned: "#6b7f73",
  declined: "#c4483a",
  cancelled: "#c4483a",
};

export default function Dashboard() {
  const syncMe = useMutation(api.users.syncMe);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("browse");

  useEffect(() => {
    syncMe().then(() => setReady(true), () => setReady(false));
  }, [syncMe]);

  const me = useQuery(api.users.me, ready ? {} : "skip");
  const listings = useQuery(api.tools.myListings, ready ? {} : "skip");
  const requests = useQuery(api.loans.myRequests, ready ? {} : "skip");
  const incoming = useQuery(api.loans.incoming, ready ? {} : "skip");

  const waiting = incoming?.filter((l) => l.status === "pending").length ?? 0;
  const onLoan = listings?.filter((t) => t.status === "on_loan").length ?? 0;
  const first = me?.name?.split(" ")[0];

  const tabs: Array<[Tab, string, number | null]> = [
    ["browse", "Browse tools", null],
    ["listings", "My listings", listings?.length ?? null],
    ["requests", "My requests", requests?.length ?? null],
    ["incoming", "Incoming requests", waiting || null],
  ];

  return (
    <>
      <PageHero
        title={first ? `Hi ${first}.` : "Your loop"}
        sub="Browse tools, manage your listings, and answer requests."
        stats={[
          { value: listings?.length ?? 0, label: "tools listed" },
          { value: onLoan, label: "out on loan" },
          { value: waiting, label: "waiting for your answer" },
        ]}
      />
      <main className="wrap app">
        {!ready ? (
          <p className="emptyblock">Setting up your account…</p>
        ) : (
          <>
            <nav className="tabs" role="tablist">
              {tabs.map(([key, label, count]) => (
                <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
                  {label}
                  {count !== null && <span className={`count ${key === "incoming" ? "hot" : ""}`}>{count}</span>}
                </button>
              ))}
            </nav>
            <div className="tabpanel" key={tab}>
              {tab === "browse" && <Browse />}
              {tab === "listings" && <Listings />}
              {tab === "requests" && <MyRequests goBrowse={() => setTab("browse")} />}
              {tab === "incoming" && <Incoming />}
            </div>
          </>
        )}
      </main>
    </>
  );
}

function ErrorLine({ error }: { error: string | null }) {
  return error ? <div className="error" role="alert">{error}</div> : null;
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
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <div className="filters" role="group" aria-label="Filter by category">
        <button className="pill" aria-pressed={category === ""} onClick={() => setCategory("")}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c} className="pill" aria-pressed={category === c} onClick={() => setCategory(category === c ? "" : c)}>{c}</button>
        ))}
      </div>
      <ErrorLine error={error} />
      {tools === undefined ? <p className="emptyblock">Loading…</p> : tools.length === 0 ? (
        <EmptyBlock title="Nothing here yet" text={category ? `No ${category.toLowerCase()} listed.` : "No tools are listed. List the first one from My listings."} />
      ) : (
        <ul className="cards">
          {tools.map((t) => (
            <li key={t.id} className="card">
              <div className="card-top">
                <Chip>{t.category}</Chip>
                <Chip tone={statusTone(t.status)}>{t.status === "on_loan" ? "On loan" : "Available"}</Chip>
              </div>
              <h3 className="name">{t.name}</h3>
              <p className="meta">
                {t.condition} · {t.isMine ? "Yours" : `Lent by ${t.ownerName}`}
                {t.ownerTrusted && <> <Chip tone="ok">Trusted lender</Chip></>}
              </p>
              {t.description && <p className="desc">{t.description}</p>}
              {openId === t.id && (
                <form
                  className="daterange"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await run(() => request({ toolId: t.id as Id<"tools">, startDate: start, endDate: end }));
                    if (ok) setOpenId(null);
                  }}
                >
                  <label>From<input type="date" value={start} min={today} onChange={(e) => setStart(e.target.value)} required /></label>
                  <label>Until<input type="date" value={end} min={start || today} onChange={(e) => setEnd(e.target.value)} required /></label>
                  <div className="daterange-foot">
                    <span>{start && end && end >= start ? `${dayCount(start, end)} day${dayCount(start, end) === 1 ? "" : "s"}` : "Pick the dates"}</span>
                    <button className="btn small">Send request</button>
                  </div>
                </form>
              )}
              <div className="card-actions">
                {!t.isMine && (
                  <button className="btn small" onClick={() => setOpenId(openId === t.id ? null : t.id)}>
                    {openId === t.id ? "Close" : "Request to borrow"}
                  </button>
                )}
                {t.canRemove && !t.isMine && (
                  <button className="btn small danger" onClick={() => run(() => remove({ toolId: t.id as Id<"tools"> }))}>Remove (admin)</button>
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
      <ErrorLine error={error} />
      {tools === undefined ? <p className="emptyblock">Loading…</p> : tools.length === 0 ? (
        <EmptyBlock title="Your shelf is empty" text="List something you rarely use. Neighbors can then ask to borrow it." />
      ) : (
        <ul className="cards">
          {tools.map((t) => (
            <li key={t.id} className="card">
              <div className="card-top">
                <Chip>{t.category}</Chip>
                <Chip tone={statusTone(t.status)}>{t.status === "on_loan" ? "On loan" : "Available"}</Chip>
              </div>
              <h3 className="name">{t.name}</h3>
              <p className="meta">{t.condition}</p>
              {t.description && <p className="desc">{t.description}</p>}
              <div className="card-actions">
                <button className="btn small danger" onClick={() => run(() => remove({ toolId: t.id as Id<"tools"> }))}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

type LoanView = {
  id: Id<"loans">;
  toolName: string;
  counterpartyName: string;
  startDate: string;
  endDate: string;
  status: string;
  overdue: boolean;
  activity: Array<{ type: "notification" | "reminder" | "failure"; status: string; at: number }>;
};

function LoanRow({ l, who, children }: { l: LoanView; who: string; children?: React.ReactNode }) {
  const days = dayCount(l.startDate, l.endDate);
  return (
    <li className="loan" style={{ ["--bar" as string]: l.overdue ? "#c4483a" : BAR[l.status] }}>
      <div className="dates">
        <strong>{shortDate(l.startDate)}</strong>
        <span>to {shortDate(l.endDate)}</span>
        <small>{days > 0 ? `${days} day${days === 1 ? "" : "s"}` : "dates need a fix"}</small>
      </div>
      <div className="body">
        <h3 className="name">{l.toolName}</h3>
        <p className="meta">{who} {l.counterpartyName}</p>
        <div className="chips">
          <Chip tone={statusTone(l.status)}>{l.status}</Chip>
          {l.overdue && <Chip tone="bad">overdue</Chip>}
        </div>
        <ActivityLine events={l.activity} />
      </div>
      <div className="actions">{children}</div>
    </li>
  );
}

function MyRequests({ goBrowse }: { goBrowse: () => void }) {
  const loans = useQuery(api.loans.myRequests, {});
  const cancel = useMutation(api.loans.cancel);
  const { run, error } = useAction();
  if (loans === undefined) return <p className="emptyblock">Loading…</p>;
  if (loans.length === 0)
    return <EmptyBlock title="No requests yet" text="Find a tool and ask for the dates you need." action={<button className="btn" onClick={goBrowse}>Browse tools</button>} />;
  return (
    <>
      <ErrorLine error={error} />
      <ul className="loans">
        {loans.map((l) => (
          <LoanRow key={l.id} l={l} who="From">
            {l.status === "pending" && <button className="btn small secondary" onClick={() => run(() => cancel({ loanId: l.id }))}>Cancel request</button>}
          </LoanRow>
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
  if (loans === undefined) return <p className="emptyblock">Loading…</p>;
  if (loans.length === 0) return <EmptyBlock title="Nothing to answer" text="When a neighbor asks to borrow one of your tools, it shows up here." />;
  return (
    <>
      <ErrorLine error={error} />
      <ul className="loans">
        {loans.map((l) => (
          <LoanRow key={l.id} l={l} who="Requested by">
            {l.status === "pending" && (
              <>
                <button className="btn small" onClick={() => run(() => respond({ loanId: l.id, decision: "approved" }))}>Approve</button>
                <button className="btn small secondary" onClick={() => run(() => respond({ loanId: l.id, decision: "declined" }))}>Decline</button>
              </>
            )}
            {l.status === "approved" && <button className="btn small" onClick={() => run(() => markReturned({ loanId: l.id }))}>Mark returned</button>}
          </LoanRow>
        ))}
      </ul>
    </>
  );
}
