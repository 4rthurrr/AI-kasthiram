import { z } from "zod";
import {
  ConditionStatusSchema,
  ConstraintTypeSchema,
  ProductCategorySchema,
  StrategyIdSchema,
} from "./domain";

export const DonationDetectedItemSchema = z.object({
  productName: z.string().min(1),
  normalizedCategory: ProductCategorySchema,
  visibleQuantity: z.number().int().min(0),
  packageSize: z.number().positive().nullish().transform((v) => v ?? null),
  measurementUnit: z.string().min(1),
  distributionUnit: z.string().min(1),
  visibleExpiry: z.string().nullish().transform((v) => v ?? null),
  observableCondition: ConditionStatusSchema,
  compatibilityTag: z.string().nullish().transform((v) => v ?? null),
  sourceObservation: z.string().min(1),
  uncertainty: z.enum(["LOW", "MEDIUM", "HIGH"]),
  missingInformation: z.array(z.string()).default([]),
  boundingBox: z
    .object({
      ymin: z.number().min(0).max(1000),
      xmin: z.number().min(0).max(1000),
      ymax: z.number().min(0).max(1000),
      xmax: z.number().min(0).max(1000),
    })
    .nullish()
    .transform((v) => v ?? null),
});
export type DonationDetectedItem = z.infer<typeof DonationDetectedItemSchema>;

export const DonationExtractionResponseSchema = z.object({
  items: z.array(DonationDetectedItemSchema),
  sceneSummary: z.string(),
  warnings: z.array(z.string()).default([]),
  requiresManualCountCheck: z.boolean(),
});
export type DonationExtractionResponse = z.infer<
  typeof DonationExtractionResponseSchema
>;

export const HouseholdExtractedItemSchema = z.object({
  productName: z.string().min(1),
  normalizedCategory: ProductCategorySchema,
  requestedQuantity: z.number().int().positive(),
  unit: z.string().min(1),
  compatibilityTag: z.string().nullish().transform((v) => v ?? null),
  sourceEvidence: z.string().min(1),
  uncertainty: z.enum(["LOW", "MEDIUM", "HIGH"]),
});
export type HouseholdExtractedItem = z.infer<
  typeof HouseholdExtractedItemSchema
>;

export const HouseholdExtractedConstraintSchema = z.object({
  constraintType: ConstraintTypeSchema,
  label: z.string().min(1),
  excludedRequiresCooking: z.boolean(),
  requiredCompatibilityTag: z.string().nullish().transform((v) => v ?? null),
  sourceEvidence: z.string().min(1),
});
export type HouseholdExtractedConstraint = z.infer<
  typeof HouseholdExtractedConstraintSchema
>;

export const HouseholdExtractionResponseSchema = z.object({
  detectedLanguage: z.string(),
  suggestedHouseholdCode: z.string().min(1),
  explicitlyReportedHouseholdSize: z
    .number()
    .int()
    .positive()
    .nullish()
    .transform((v) => v ?? null),
  requestedItems: z.array(HouseholdExtractedItemSchema),
  operationalConstraints: z.array(HouseholdExtractedConstraintSchema),
  ambiguities: z.array(z.string()).default([]),
  clarificationQuestions: z.array(z.string()).default([]),
  translatedEnglishSummary: z.string(),
});
export type HouseholdExtractionResponse = z.infer<
  typeof HouseholdExtractionResponseSchema
>;

export const AgentToolExecutionEventSchema = z.object({
  round: z.number().int().positive(),
  toolName: z.string(),
  args: z.record(z.unknown()),
  durationMs: z.number().min(0),
  status: z.enum(["SUCCESS", "REJECTED", "ERROR"]),
  resultSummary: z.string(),
  timestamp: z.string(),
});
export type AgentToolExecutionEvent = z.infer<
  typeof AgentToolExecutionEventSchema
>;

export const AllocationAgentRecommendationSchema = z.object({
  recommendedSimulationId: z.string(),
  recommendedStrategyId: StrategyIdSchema,
  headline: z.string(),
  rationale: z.string(),
  verifiedMetricsCited: z.array(z.string()),
  tradeoffs: z.array(z.string()),
  unresolvedQuestions: z.array(z.string()),
  requiresCoordinatorApproval: z.literal(true),
  modelId: z.string(),
  mode: z.enum(["LIVE_GEMINI", "RECORDED_DEMO"]),
  toolEvents: z.array(AgentToolExecutionEventSchema),
  totalDurationMs: z.number().min(0),
});
export type AllocationAgentRecommendation = z.infer<
  typeof AllocationAgentRecommendationSchema
>;

export const MultilingualAppealResponseSchema = z.object({
  english: z.string().min(1),
  sinhala: z.string().min(1),
  tamil: z.string().min(1),
  verifiedShortagesCited: z.array(z.string()),
  safetyDisclaimer: z.string(),
  modelId: z.string(),
  mode: z.enum(["LIVE_GEMINI", "RECORDED_DEMO"]),
});
export type MultilingualAppealResponse = z.infer<
  typeof MultilingualAppealResponseSchema
>;
