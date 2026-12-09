"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { Badge, Button, Card } from "@/components/ui/primitives";

export default function AuthPage() {
  const router = useRouter();
  const { user, mode, setMode, refreshSession, refreshLiveState, signOut } =
    useReliefKit();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Authentication failed.");
        return;
      }
      const authed = await refreshSession();
      if (authed) {
        await refreshLiveState();
      }
      router.push("/dashboard");
    } catch {
      setError("Network error while signing in.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto py-8 space-y-6">
      <div className="space-y-2">
        <Badge variant="navy">
          <Lock className="w-3.5 h-3.5" />
          Supabase SSR Authentication
        </Badge>
        <h1 className="text-2xl font-bold text-slate-900">
          Team Live Operational Mode Sign-In
        </h1>
        <p className="text-sm text-slate-600">
          Authenticate with a preconfigured ReliefKit Coordinator or Volunteer
          account to persist confirmed donations, households, and transactional
          reservations in Supabase and invoke live Gemini API endpoints.
        </p>
      </div>

      {user ? (
        <Card className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900">{user.displayName}</div>
              <div className="text-xs text-slate-500">
                {user.email} · Role:{" "}
                <span className="uppercase font-semibold text-teal-700">
                  {user.role}
                </span>
              </div>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
            <div>
              <span className="font-semibold">Assigned Centre:</span>{" "}
              {user.centreName}
            </div>
            <div>
              <span className="font-semibold">Current Mode:</span>{" "}
              {mode === "LIVE" ? "Live Operational Mode" : "Public Demo Mode"}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              variant="primary"
              onClick={() => {
                setMode("LIVE");
                router.push("/allocation");
              }}
            >
              Continue in Live Mode
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setMode("DEMO");
                router.push("/allocation");
              }}
            >
              Use Public Demo Sandbox
            </Button>
            <Button variant="danger" onClick={() => void signOut()}>
              Sign Out
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="p-6 space-y-5">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Team Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="coordinator@reliefkit.local"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <Button
                type="submit"
                variant="navy"
                disabled={submitting}
                className="flex-1"
              >
                {submitting ? "Verifying session..." : "Sign In to Live Mode"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setMode("DEMO");
                  router.push("/allocation");
                }}
              >
                Continue in Public Demo
              </Button>
            </div>
          </form>

          <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200/80 text-xs text-amber-900 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-amber-700" />
              Competition Judge & Public Visitor Notice
            </div>
            <p className="leading-relaxed">
              No credentials are required to test ReliefKit AI. Public Demo Mode
              runs the full deterministic allocation engine, animated flow
              visualization, Strategy Lab sliders, packing workflows, and
              shortage calculators in an isolated browser sandbox without
              modifying the live database or consuming Gemini free-tier quota.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
