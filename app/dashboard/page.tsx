"use client";

import { useConvexAuth } from "convex/react";
import Header from "@/components/Header";
import Dashboard from "@/components/Dashboard";
import PageHero from "@/components/PageHero";

export default function DashboardPage() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  return (
    <>
      <Header />
      {isAuthenticated ? (
        <Dashboard />
      ) : (
        <>
          <PageHero title="Your loop" sub={isLoading ? "Loading…" : "Please sign in to see your dashboard."} stats={[]} />
        </>
      )}
    </>
  );
}
