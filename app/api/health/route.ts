import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { getGeminiConfig } from "@/lib/ai/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const geminiCfg = getGeminiConfig();

  let database: "connected" | "not_configured" | "unreachable" = "not_configured";
  let latencyMs: number | null = null;

  if (supabaseUrl && supabaseKey) {
    const t0 = performance.now();
    try {
      const client = createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false },
      });
      // Lightweight Auth health / REST reachability check (does not bypass RLS)
      const res = await fetch(`${supabaseUrl}/auth/v1/health`, {
        headers: { apikey: supabaseKey },
        signal: AbortSignal.timeout(5000),
      });
      latencyMs = Math.round(performance.now() - t0);
      database = res.ok ? "connected" : "unreachable";
      void client;
    } catch {
      database = "unreachable";
    }
  }

  return NextResponse.json({
    status: "ok",
    service: "reliefkit-ai",
    timestamp: new Date().toISOString(),
    database: {
      status: database,
      latencyMs,
      provider: "supabase-postgresql",
    },
    ai: {
      liveAiConfigured: geminiCfg.apiKeyConfigured && geminiCfg.liveAiEnabled,
      modelId: geminiCfg.modelId,
      fallbackModelId: geminiCfg.fallbackModelId,
      maxToolRounds: geminiCfg.maxToolRounds,
      publicDemoModeAvailable: true,
    },
  });
}
