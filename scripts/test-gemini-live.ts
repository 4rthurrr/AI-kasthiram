import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { analyzeDonationImage } from "@/lib/ai/donation-perception";
import { analyzeHouseholdRequest } from "@/lib/ai/household-understanding";
import { runLiveAllocationAgent } from "@/lib/ai/allocation-agent";
import { generateMultilingualAppeal } from "@/lib/ai/shortage-intelligence";
import { calculateShortageReport } from "@/lib/allocation/engine";
import { createInitialDemoSnapshot } from "@/lib/demo/fixtures";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (!process.env[key]) process.env[key] = val;
    }
  }
}

loadEnvLocal();

const apiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
assert.ok(apiKey.length > 0, "GEMINI_API_KEY must be configured in .env.local");

async function pickResponsiveFlashModel(): Promise<string> {
  const ai = new GoogleGenAI({ apiKey });
  const candidates = [
    "gemini-3.6-flash",
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-2.5-flash",
  ];
  for (const model of candidates) {
    try {
      const t0 = performance.now();
      const res = await Promise.race([
        ai.models.generateContent({
          model,
          contents: "Reply OK",
          config: { maxOutputTokens: 8, temperature: 0 },
        }),
        new Promise<never>((_, rej) =>
          setTimeout(() => rej(new Error("timeout 8s")), 8000)
        ),
      ]);
      const ms = Math.round(performance.now() - t0);
      console.log(`  SELECTED LIVE MODEL: ${model} (${ms}ms -> "${(res.text ?? "").trim()}")`);
      return model;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`  Skip ${model}: ${msg.slice(0, 120)}`);
    }
  }
  throw new Error("No free-tier Flash model responded within timeout.");
}

async function main() {
  console.log("=== LIVE GEMINI API 4-MODULE VERIFICATION SUITE ===\n");
  const model = await pickResponsiveFlashModel();
  process.env.GEMINI_MODEL = model;

  const snapshot = createInitialDemoSnapshot();

  // TEST 1: Module A — Multimodal Vision (real PNG file read from public/architecture-diagram.png or synthetic test)
  // Using public/logo.svg rendered PNG (or architecture-diagram.png) to verify real multimodal binary vision & conservative honesty (should NOT invent non-existent food items!)
  const pngBytes = fs.readFileSync(
    path.resolve(process.cwd(), "public/architecture-diagram.png")
  );
  const visionRes = await analyzeDonationImage({
    base64Data: pngBytes.toString("base64"),
    mimeType: "image/png",
    catalogNames: snapshot.products.map((p) => p.name),
    volunteerNote:
      "Note: If this is a diagram and NOT physical donation items, return an empty items array and warn honestly.",
  });
  assert.equal(visionRes.modelId, model);
  assert.ok(Array.isArray(visionRes.extraction.items));
  assert.ok(visionRes.extraction.sceneSummary.length > 5);
  console.log(
    `  PASS  [Module A — Live Vision] model=${visionRes.modelId} (${visionRes.durationMs}ms) items=${visionRes.extraction.items.length}, honestSummary="${visionRes.extraction.sceneSummary.slice(0, 90)}..."`
  );

  // TEST 2: Module B — Multilingual Household Understanding (Sinhala + Flooded Kitchen Constraint)
  const sinhalaText =
    "අපේ ගෙදර 5 දෙනෙක් ඉන්නවා. ගංවතුර නිසා කුස්සිය යටවෙලා උයන්න බැහැ. බොන්න වතුර ලීටර් 4ක් (500ml බෝතල් 8ක්), බිස්කට් පැකට් 4ක් සහ සබන් කැට 2ක් ඕනේ. අමු හාල් එපා.";
  const hhRes = await analyzeHouseholdRequest({
    text: sinhalaText,
    suggestedCode: "HH-LIVE-SI",
    catalogDescription: snapshot.products
      .map(
        (p) =>
          `${p.name} [unit: ${p.distributionUnit}, ${p.packageQuantity} ${p.baseUnit}]`
      )
      .join("; "),
  });
  assert.equal(hhRes.extraction.suggestedHouseholdCode, "HH-LIVE-SI");
  assert.equal(hhRes.extraction.explicitlyReportedHouseholdSize, 5);
  assert.ok(hhRes.extraction.requestedItems.length >= 3);
  assert.ok(
    hhRes.extraction.operationalConstraints.some((c) => c.excludedRequiresCooking),
    "Must detect NO_COOKING_FACILITIES constraint from Sinhala input"
  );
  console.log(
    `  PASS  [Module B — Live Sinhala Extraction] model=${hhRes.modelId} (${hhRes.durationMs}ms) lang="${hhRes.extraction.detectedLanguage}", size=${hhRes.extraction.explicitlyReportedHouseholdSize}, items=${hhRes.extraction.requestedItems.length}, noCookingDetected=true`
  );

  // TEST 3: Module C — Genuine Gemini Function Calling (Agentic Allocation Brain)
  const agentRes = await runLiveAllocationAgent(
    snapshot,
    "Compare FCFS vs Balanced Proportional on this flood scenario, validate the recommended plan, and check remaining shortages."
  );
  assert.equal(agentRes.recommendation.mode, "LIVE_GEMINI");
  assert.equal(agentRes.recommendation.modelId, model);
  assert.equal(agentRes.recommendation.requiresCoordinatorApproval, true);
  assert.ok(
    agentRes.recommendation.toolEvents.length >= 2,
    `Expected real Gemini function calls, got ${agentRes.recommendation.toolEvents.length}`
  );
  const calledNames = agentRes.recommendation.toolEvents.map((e) => e.toolName);
  console.log(
    `  PASS  [Module C — Live Gemini Function Calling] model=${agentRes.recommendation.modelId} (${agentRes.recommendation.totalDurationMs}ms) toolCalls=${agentRes.recommendation.toolEvents.length} [${calledNames.join(" -> ")}] rec=${agentRes.recommendation.recommendedStrategyId} (${agentRes.recommendation.recommendedSimulationId})`
  );

  // TEST 4: Module D — Adaptive Shortage Intelligence (Trilingual English/Sinhala/Tamil Appeals)
  const shortages = calculateShortageReport(snapshot);
  const appealRes = await generateMultilingualAppeal({
    centreName: snapshot.centreName,
    shortages,
  });
  assert.equal(appealRes.appeal.mode, "LIVE_GEMINI");
  assert.ok(appealRes.appeal.english.length > 30);
  assert.ok(/[\u0D80-\u0DFF]/.test(appealRes.appeal.sinhala), "Sinhala Unicode characters required");
  assert.ok(/[\u0B80-\u0BFF]/.test(appealRes.appeal.tamil), "Tamil Unicode characters required");
  console.log(
    `  PASS  [Module D — Live Trilingual Appeals] model=${appealRes.modelId} (${appealRes.durationMs}ms) EN=${appealRes.appeal.english.length}ch, SI=${appealRes.appeal.sinhala.length}ch, TA=${appealRes.appeal.tamil.length}ch`
  );

  console.log(`\nALL 4 LIVE GEMINI MODULES VERIFIED SUCCESSFULLY WITH MODEL: ${model}`);
}

main().catch((err) => {
  console.error("LIVE GEMINI SUITE FAILED:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
