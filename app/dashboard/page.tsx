"use client";

import { useConvexAuth } from "convex/react";
import Header from "@/components/Header";
import Dashboard from "@/components/Dashboard";

export default function DashboardPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  return (
    <>
      <Header />
      <main className="wrap app">
        <h1 className="page-title">Your loop</h1>
        <p className="page-sub">Browse tools, manage your listings, and answer requests.</p>
        {isLoading ? <p className="empty">Loading…</p> : isAuthenticated ? <Dashboard /> : (
          <p className="empty">Please sign in.</p>
        )}
      </main>
    </>
  );
}
