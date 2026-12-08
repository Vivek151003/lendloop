"use client";

import Link from "next/link";
import { SignInButton, UserButton } from "@clerk/nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";

export default function Header() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  return (
    <header className="bar">
      <div className="wrap">
        <Link href="/" className="logo">
          Lend<span>Loop</span>
        </Link>
        <span className="grow" />
        {isAuthenticated && (
          <>
            <Link href="/dashboard" className="navlink">Dashboard</Link>
            {me?.role === "admin" && <Link href="/admin" className="navlink">Admin</Link>}
            <UserButton />
          </>
        )}
        {!isAuthenticated && !isLoading && (
          <SignInButton mode="modal">
            <button className="btn small">Sign in</button>
          </SignInButton>
        )}
      </div>
    </header>
  );
}
