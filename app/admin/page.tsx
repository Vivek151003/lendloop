"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Header from "@/components/Header";
import PageHero from "@/components/PageHero";
import { Chip, dayCount, shortDate, statusTone, useAction } from "@/components/ui";

const BAR: Record<string, string> = { pending: "var(--accent)", approved: "#3f9d6a", returned: "#6b7f73", declined: "#c4483a", cancelled: "#c4483a" };

export default function AdminPage() {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const isAdmin = me?.role === "admin";
  // Queries are skipped for non-admins; Convex also rejects them server-side.
  const loans = useQuery(api.admin.listLoans, isAdmin ? {} : "skip");
  const users = useQuery(api.admin.listUsers, isAdmin ? {} : "skip");
  const setTrusted = useMutation(api.admin.setTrustedLender);
  const { run, error } = useAction();

  const sub = me === undefined ? "Loading…" : isAdmin ? "Members, trusted lenders and every loan in one place." : "This area is for admins only.";
  return (
    <>
      <Header />
      <PageHero
        title="Admin"
        sub={sub}
        stats={
          isAdmin
            ? [
                { value: users?.length ?? 0, label: "members" },
                { value: users?.filter((u) => u.trustedLender).length ?? 0, label: "trusted lenders" },
                { value: loans?.filter((l) => l.status === "approved").length ?? 0, label: "loans out now" },
              ]
            : []
        }
      />
      <main className="wrap app">
        {isAdmin && (
          <>
            {error && <div className="error" role="alert">{error}</div>}
            <h2>Members</h2>
            <ul className="cards">
              {users?.map((u) => (
                <li key={u.id} className="card member">
                  <div className="card-top">
                    <span className="avatar" aria-hidden="true">{u.name.slice(0, 1).toUpperCase()}</span>
                    <Chip>{u.role}</Chip>
                    {u.trustedLender && <Chip tone="ok">Trusted lender</Chip>}
                  </div>
                  <h3 className="name">{u.name}</h3>
                  <div className="card-actions">
                    <button className={`btn small ${u.trustedLender ? "secondary" : ""}`} onClick={() => run(() => setTrusted({ userId: u.id, trusted: !u.trustedLender }))}>
                      {u.trustedLender ? "Remove trusted" : "Mark trusted"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <h2>All loans</h2>
            {loans && loans.length === 0 && <p className="emptyblock">No loans yet.</p>}
            <ul className="loans">
              {loans?.map((l) => {
                const days = dayCount(l.startDate, l.endDate);
                return (
                  <li key={l.id} className="loan" style={{ ["--bar" as string]: BAR[l.status] }}>
                    <div className="dates">
                      <strong>{shortDate(l.startDate)}</strong>
                      <span>to {shortDate(l.endDate)}</span>
                      <small>{days > 0 ? `${days} day${days === 1 ? "" : "s"}` : "dates need a fix"}</small>
                    </div>
                    <div className="body">
                      <h3 className="name">{l.toolName}</h3>
                      <p className="meta">{l.lenderName} lends to {l.borrowerName}</p>
                      <div className="chips"><Chip tone={statusTone(l.status)}>{l.status}</Chip></div>
                    </div>
                    <div className="actions" />
                  </li>
                );
              })}
            </ul>
            <p className="meta" style={{ marginTop: 28 }}>To remove a listing, use “Remove (admin)” on a tool card in Browse tools.</p>
          </>
        )}
      </main>
    </>
  );
}
