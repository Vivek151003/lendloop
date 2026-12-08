"use client";

import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Header from "@/components/Header";
import { Chip, statusTone, useAction } from "@/components/ui";

export default function AdminPage() {
  const { isAuthenticated } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const isAdmin = me?.role === "admin";
  // Queries are skipped for non-admins; Convex also rejects them server-side.
  const loans = useQuery(api.admin.listLoans, isAdmin ? {} : "skip");
  const users = useQuery(api.admin.listUsers, isAdmin ? {} : "skip");
  const setTrusted = useMutation(api.admin.setTrustedLender);
  const { run, error } = useAction();

  return (
    <>
      <Header />
      <main className="wrap app">
        <h1 className="page-title">Admin</h1>
        {me === undefined ? <p className="empty">Loading…</p> : !isAdmin ? (
          <p className="empty">Admins only.</p>
        ) : (
          <>
            {error && <div className="error" role="alert">{error}</div>}
            <h2>Lenders</h2>
            <ul className="list">
              {users?.map((u) => (
                <li key={u.id} className="item">
                  <div className="body"><span className="title">{u.name}</span> <Chip>{u.role}</Chip> {u.trustedLender && <Chip tone="ok">Trusted lender</Chip>}</div>
                  <div className="actions">
                    <button className="btn small secondary" onClick={() => run(() => setTrusted({ userId: u.id, trusted: !u.trustedLender }))}>
                      {u.trustedLender ? "Remove trusted" : "Mark trusted"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <h2>All loans</h2>
            <ul className="list">
              {loans?.map((l) => (
                <li key={l.id} className="item">
                  <div className="body">
                    <div className="title">{l.toolName} <Chip tone={statusTone(l.status)}>{l.status}</Chip></div>
                    <div className="meta">{l.lenderName} → {l.borrowerName} · {l.startDate} → {l.endDate}</div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="meta">To remove a listing, use “Remove (admin)” on the Browse tab of the dashboard.</p>
          </>
        )}
      </main>
    </>
  );
}
