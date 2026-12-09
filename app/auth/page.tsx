"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import { useReliefKit } from "@/components/providers/ReliefKitProvider";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Badge, Button, Card } from "@/components/ui/primitives";

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  email_not_allowlisted:
    "Your Google account is not on the authorized Team HTTP 503 allowlist for live database mutations. Please continue in Public Demo Mode (full functionality, isolated sandbox).",
  oauth_exchange_failed:
    "OAuth 2.0 code exchange failed. Verify Google provider credentials and callback URL in Supabase Auth.",
  missing_oauth_code:
    "OAuth 2.0 sign-in was cancelled or returned no authorization code.",
  supabase_not_configured: "Supabase environment is not configured.",
};

function AuthPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const oauthErrorKey = searchParams.get("error");
  const { user, mode, setMode, refreshSession, refreshLiveState, signOut } =
    useReliefKit();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState(false);
  const [error, setError] = useState<string | null>(
    oauthErrorKey
      ? OAUTH_ERROR_MESSAGES[oauthErrorKey] ?? "OAuth 2.0 sign-in failed."
      : null
  );

  async function handleGoogleOAuth() {
    setError(null);
    setOauthLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setError("Supabase client is not configured.");
        setOauthLoading(false);
        return;
      }
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
          queryParams: {
            prompt: "select_account",
          },
        },
      });
      if (oauthErr) {
        setError(
          `Google OAuth 2.0 sign-in unavailable: ${oauthErr.message}. Enable Google provider in Supabase Auth or use team email/password below.`
        );
        setOauthLoading(false);
      }
    } catch {
      setError("Failed to start Google OAuth 2.0 flow.");
      setOauthLoading(false);
    }
  }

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
          Supabase Auth · OAuth 2.0 (PKCE) & SSR Sessions
        </Badge>
        <h1 className="text-2xl font-bold text-slate-900">
          Team Live Operational Mode Sign-In
        </h1>
        <p className="text-sm text-slate-600">
          Sign in with an allowlisted Team HTTP 503 Google account (OAuth 2.0)
          or preconfigured Coordinator/Volunteer credentials to persist data in
          Supabase and invoke live Gemini API endpoints.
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
          {/* OAuth 2.0 Google Sign-In */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => void handleGoogleOAuth()}
              disabled={oauthLoading}
              className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-800 shadow-xs transition-colors cursor-pointer disabled:opacity-50"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.29a7.2 7.2 0 0 1 0-4.58v-3.1H1.28a12 12 0 0 0 0 10.78l4-3.1Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1C6.23 6.87 8.88 4.76 12 4.76Z"
                />
              </svg>
              {oauthLoading
                ? "Redirecting to Google OAuth 2.0..."
                : "Continue with Google (OAuth 2.0)"}
            </button>
            <p className="text-[11px] text-slate-500 text-center">
              Protected by server-side team allowlist (`team_oauth_allowlist`)
            </p>
          </div>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 text-[11px] font-semibold uppercase text-slate-400">
              Or Team Email / Password
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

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
                placeholder="coordinator@reliefkit.test"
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
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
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

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="max-w-xl mx-auto py-8 text-sm text-slate-500">Loading authentication...</div>}>
      <AuthPageContent />
    </Suspense>
  );
}
