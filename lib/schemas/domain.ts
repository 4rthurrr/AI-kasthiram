import { z } from "zod";

export const UserRoleSchema = z.enum(["coordinator", "volunteer"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const VerificationStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "REJECTED",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const ConditionStatusSchema = z.enum([
  "GOOD",
  "DAMAGED",
  "EXPIRED",
  "UNVERIFIED",
]);
export type ConditionStatus = z.infer<typeof ConditionStatusSchema>;

export const MovementTypeSchema = z.enum([
  "RECEIVED",
  "RESERVED",
  "RELEASED",
  "DISTRIBUTED",
  "ADJUSTED",
  "REJECTED",
]);
export type MovementType = z.infer<typeof MovementTypeSchema>;

export const KitStatusSchema = z.enum([
  "DRAFT",
  "APPROVED",
  "PACKED",
  "DISTRIBUTED",
  "CANCELLED",
]);
export type KitStatus = z.infer<typeof KitStatusSchema>;

export const StrategyIdSchema = z.enum([
  "FCFS",
  "BALANCED_PROPORTIONAL",
  "COMPLETE_KIT_FOCUS",
  "COORDINATOR_PRIORITY",
]);
export type StrategyId = z.infer<typeof StrategyIdSchema>;

export const ConstraintTypeSchema = z.enum([
  "NO_COOKING_FACILITIES",
  "PRODUCT_COMPATIBILITY",
  "COORDINATOR_RESTRICTION",
]);
export type ConstraintType = z.infer<typeof ConstraintTypeSchema>;

export const ProductCategorySchema = z.enum([
  "STAPLE_FOOD",
  "DRINKING_WATER",
  "READY_TO_EAT",
  "HYGIENE",
  "INFANT_CARE",
  "MEDICAL_FIRST_AID",
  "SHELTER_NFI",
  "OTHER",
]);
export type ProductCategory = z.infer<typeof ProductCategorySchema>;

export const ProductSchema = z.object({
  id: z.string().min(1),
  centreId: z.string().min(1),
  sku: z.string().min(1),
  name: z.string().min(1),
  category: ProductCategorySchema,
  distributionUnit: z.string().min(1),
  packageQuantity: z.number().positive(),
  baseUnit: z.string().min(1),
  requiresCooking: z.boolean().default(false),
  compatibilityTag: z.string().nullable().default(null),
  active: z.boolean().default(true),
});
export type Product = z.infer<typeof ProductSchema>;

export const InventoryBalanceSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1),
  sku: z.string().min(1),
  category: ProductCategorySchema,
  distributionUnit: z.string().min(1),
  packageQuantity: z.number().positive(),
  baseUnit: z.string().min(1),
  requiresCooking: z.boolean(),
  compatibilityTag: z.string().nullable(),
  confirmedStock: z.number().int().min(0),
  reservedStock: z.number().int().min(0),
  distributedStock: z.number().int().min(0),
  availableStock: z.number().int().min(0),
  expiredOrRejectedStock: z.number().int().min(0).default(0),
});
export type InventoryBalance = z.infer<typeof InventoryBalanceSchema>;

export const HouseholdConstraintSchema = z.object({
  id: z.string().min(1),
  householdId: z.string().min(1),
  constraintType: ConstraintTypeSchema,
  label: z.string().min(1),
  excludedCategories: z.array(ProductCategorySchema).default([]),
  excludedRequiresCooking: z.boolean().default(false),
  requiredCompatibilityTags: z.array(z.string()).default([]),
  sourceEvidence: z.string().min(1),
  approved: z.boolean(),
});
export type HouseholdConstraint = z.infer<typeof HouseholdConstraintSchema>;

export const HouseholdRequestLineSchema = z.object({
  id: z.string().min(1),
  householdId: z.string().min(1),
  productId: z.string().min(1),
  requestedQuantity: z.number().int().positive(),
  fulfilledQuantity: z.number().int().min(0).default(0),
  reservedQuantity: z.number().int().min(0).default(0),
  distributionUnit: z.string().min(1),
  compatibilityTag: z.string().nullable().default(null),
  sourceEvidence: z.string().default(""),
  confirmationStatus: VerificationStatusSchema,
});
export type HouseholdRequestLine = z.infer<typeof HouseholdRequestLineSchema>;

export const HouseholdSchema = z.object({
  id: z.string().min(1),
  centreId: z.string().min(1),
  householdCode: z.string().min(1),
  reportedHouseholdSize: z.number().int().positive(),
  requestOrder: z.number().int().positive(),
  approvedPriority: z.number().int().min(1).max(5).default(2),
  requestStatus: z.enum(["PENDING", "CONFIRMED", "PARTIALLY_FULFILLED", "FULFILLED"]),
  notes: z.string().optional(),
  requests: z.array(HouseholdRequestLineSchema),
  constraints: z.array(HouseholdConstraintSchema),
});
export type Household = z.infer<typeof HouseholdSchema>;

export const ReliefKitItemSchema = z.object({
  id: z.string().min(1),
  kitId: z.string().min(1),
  productId: z.string().min(1),
  productName: z.string().min(1),
  quantity: z.number().int().positive(),
  distributionUnit: z.string().min(1),
  packageQuantity: z.number().positive(),
  baseUnit: z.string().min(1),
  packedChecked: z.boolean().default(false),
});
export type ReliefKitItem = z.infer<typeof ReliefKitItemSchema>;

export const ReliefKitSchema = z.object({
  id: z.string().min(1),
  centreId: z.string().min(1),
  allocationRunId: z.string().nullable().default(null),
  householdId: z.string().min(1),
  householdCode: z.string().min(1),
  status: KitStatusSchema,
  strategyId: StrategyIdSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
  items: z.array(ReliefKitItemSchema),
  outstandingItems: z.array(
    z.object({
      productId: z.string(),
      productName: z.string(),
      shortageQuantity: z.number().int().positive(),
      distributionUnit: z.string(),
      packageQuantity: z.number().positive(),
      baseUnit: z.string(),
    })
  ),
});
export type ReliefKit = z.infer<typeof ReliefKitSchema>;

export const AllocationItemResultSchema = z.object({
  householdId: z.string(),
  householdCode: z.string(),
  requestLineId: z.string(),
  productId: z.string(),
  productName: z.string(),
  distributionUnit: z.string(),
  packageQuantity: z.number().positive(),
  baseUnit: z.string(),
  outstandingDemand: z.number().int().min(0),
  allocatedQuantity: z.number().int().min(0),
  unfulfilledQuantity: z.number().int().min(0),
  fulfilmentRatio: z.number().min(0).max(1),
  blockedByConstraint: z.string().nullable().default(null),
});
export type AllocationItemResult = z.infer<typeof AllocationItemResultSchema>;

export const ProductAllocationMetricSchema = z.object({
  productId: z.string(),
  productName: z.string(),
  distributionUnit: z.string(),
  packageQuantity: z.number().positive(),
  baseUnit: z.string(),
  availableInventory: z.number().int().min(0),
  totalDemand: z.number().int().min(0),
  totalAllocated: z.number().int().min(0),
  totalUnfulfilled: z.number().int().min(0),
  remainingStock: z.number().int().min(0),
  productFulfilmentRatio: z.number().min(0).max(1),
  minHouseholdFulfilmentRatio: z.number().min(0).max(1),
  householdsDemanding: z.number().int().min(0),
  householdsFullyFulfilled: z.number().int().min(0),
  householdsUnfulfilled: z.number().int().min(0),
});
export type ProductAllocationMetric = z.infer<typeof ProductAllocationMetricSchema>;

export const ValidationIssueSchema = z.object({
  code: z.string(),
  severity: z.enum(["ERROR", "WARNING"]),
  message: z.string(),
  entityId: z.string().optional(),
});
export type ValidationIssue = z.infer<typeof ValidationIssueSchema>;

export const AllocationValidationResultSchema = z.object({
  valid: z.boolean(),
  inventoryConserved: z.boolean(),
  noNegativeStock: z.boolean(),
  constraintsRespected: z.boolean(),
  prioritiesRespected: z.boolean(),
  issues: z.array(ValidationIssueSchema),
});
export type AllocationValidationResult = z.infer<typeof AllocationValidationResultSchema>;

export const AllocationSimulationResultSchema = z.object({
  simulationId: z.string(),
  strategyId: StrategyIdSchema,
  strategyName: z.string(),
  strategyDescription: z.string(),
  tradeoffDisclosure: z.string(),
  inventoryVersion: z.number().int().min(0),
  computedAt: z.string(),
  calculationDurationMs: z.number().min(0),
  allocations: z.array(AllocationItemResultSchema),
  productMetrics: z.array(ProductAllocationMetricSchema),
  summary: z.object({
    totalHouseholds: z.number().int().min(0),
    fullyCompletedKits: z.number().int().min(0),
    partiallyFulfilledHouseholds: z.number().int().min(0),
    unfulfilledHouseholds: z.number().int().min(0),
    minProductHouseholdFulfilment: z.number().min(0).max(1),
    normalizedLineFulfilmentScore: z.number().min(0).max(1),
    scarceProductsCount: z.number().int().min(0),
  }),
  validation: AllocationValidationResultSchema,
});
export type AllocationSimulationResult = z.infer<typeof AllocationSimulationResultSchema>;

export const PlanningSnapshotSchema = z.object({
  centreId: z.string(),
  centreName: z.string(),
  inventoryVersion: z.number().int().min(0),
  capturedAt: z.string(),
  products: z.array(ProductSchema),
  inventory: z.array(InventoryBalanceSchema),
  households: z.array(HouseholdSchema),
});
export type PlanningSnapshot = z.infer<typeof PlanningSnapshotSchema>;

export const AuditEventSchema = z.object({
  id: z.string(),
  centreId: z.string(),
  actorLabel: z.string(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  metadata: z.record(z.unknown()),
  createdAt: z.string(),
});
export type AuditEvent = z.infer<typeof AuditEventSchema>;
