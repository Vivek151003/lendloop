"use client";

import Link from "next/link";
import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Header from "@/components/Header";

export default function Landing() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const tools = useQuery(api.tools.listPublic, {}); // public query: name + category only
  return (
    <>
      <Header />
      <main className="wrap">
        <section className="hero">
          <h1>LendLoop</h1>
          <p>Borrow what you need. Lend what you don&apos;t.</p>
          {isAuthenticated ? (
            <Link href="/dashboard" className="btn">Open dashboard</Link>
          ) : (
            !isLoading && (
              <SignInButton mode="modal">
                <button className="btn">Sign in to lend or borrow</button>
              </SignInButton>
            )
          )}
        </section>

        <h2>Available tools</h2>
        {tools === undefined ? (
          <p className="empty">Loading…</p>
        ) : tools.length === 0 ? (
          <p className="empty">Nothing is listed yet. Be the first to lend something.</p>
        ) : (
          <ul className="list">
            {tools.map((t) => (
              <li key={t.id} className="item">
                <span className="title">{t.name}</span>
                <span className="chip">{t.category}</span>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
