"use client";

import { useConvexAuth } from "convex/react";
import Header from "@/components/Header";
import Dashboard from "@/components/Dashboard";

export default function DashboardPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  return (
    <>
      <Header />
      <main className="wrap">
        <h2>Dashboard</h2>
        {isLoading ? <p className="empty">Loading…</p> : isAuthenticated ? <Dashboard /> : (
          <p className="empty">Please sign in.</p>
        )}
      </main>
    </>
  );
}
