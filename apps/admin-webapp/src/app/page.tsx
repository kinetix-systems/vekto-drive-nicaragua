"use client";

import React, { useEffect, useState } from "react";
import type { AdminSession } from "@vekto/shared";
import { AdminLogin } from "@/components/AdminLogin";
import { AdminShell } from "@/components/AdminShell";

const SESSION_KEY = "VEKTO_ADMIN_SESSION_V1";

export default function AdminHomePage() {
  const [session, setSession] = useState<AdminSession | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(SESSION_KEY);
      if (saved) {
        setSession(JSON.parse(saved) as AdminSession);
      }
    } catch {
      // ignore storage errors
    } finally {
      setReady(true);
    }
  }, []);

  function handleLoginSuccess(next: AdminSession) {
    setSession(next);
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  function handleLogout() {
    setSession(null);
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }

  if (!ready) {
    return <div className="min-h-screen bg-[#070B14]" />;
  }

  if (!session) {
    return <AdminLogin onSuccess={handleLoginSuccess} />;
  }

  return <AdminShell session={session} onLogout={handleLogout} />;
}
