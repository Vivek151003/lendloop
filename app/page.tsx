"use client";

import Link from "next/link";
import { SignInButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Header from "@/components/Header";
import PublicTools from "@/components/PublicTools";
import Reveal from "@/components/Reveal";
import ScrollRing from "@/components/ScrollRing";

export default function Landing() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const tools = useQuery(api.tools.listPublic, {});
  return (
    <>
      <Header />
      <main>
        <section className="field hero">
          <ScrollRing />
          <div className="wide">
            <h1>
              <span className="line"><span style={{ "--i": 0 } as React.CSSProperties}>Borrow what</span></span>
              <span className="line"><span style={{ "--i": 1 } as React.CSSProperties}>you need.</span></span>
              <span className="line"><span style={{ "--i": 2 } as React.CSSProperties}>Lend what</span></span>
              <span className="line"><span style={{ "--i": 3 } as React.CSSProperties}>you don&apos;t.</span></span>
            </h1>
            <p className="lede">LendLoop is a tool shelf for your street. List what you own, ask for what you need.</p>
            <div className="cta">
              {isAuthenticated ? (
                <Link href="/dashboard" className="btn big">Open your dashboard</Link>
              ) : (
                !isLoading && (
                  <SignInButton mode="modal">
                    <button className="btn big">Sign in to lend or borrow</button>
                  </SignInButton>
                )
              )}
            </div>
          </div>
        </section>

        <section className="section" id="shelf">
          <div className="wrap">
            <div className="shelf-head">
              <Reveal as="h2">
                {tools === undefined ? "On the shelf" : `${tools.length} ${tools.length === 1 ? "tool" : "tools"} ready to borrow`}
              </Reveal>
              <Reveal as="p" delay={1}>Names and categories only. Sign in to see who is lending and to ask for dates.</Reveal>
            </div>
            <PublicTools />
          </div>
        </section>

        <section className="section loop-steps">
          <div className="wide" style={{ maxWidth: 1480, margin: "0 auto" }}>
            <ol>
              <Reveal as="li">List what is gathering dust.</Reveal>
              <Reveal as="li" delay={1}>A neighbor asks for the dates.</Reveal>
              <Reveal as="li" delay={2}>You say yes or no.</Reveal>
              <Reveal as="li" delay={3}>
                It comes back, and the loop closes.
                <small>Each step sends a notification, and a reminder goes out if a tool stays out past its date.</small>
              </Reveal>
            </ol>
          </div>
        </section>
      </main>

      <footer className="field footer">
        <div className="wide">
          <p className="mark" aria-label="LendLoop">Lend<span>Loop</span></p>
          <p>Neighbors lending tools to neighbors.</p>
        </div>
      </footer>
    </>
  );
}
