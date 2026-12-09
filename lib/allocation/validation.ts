import type {
  AllocationItemResult,
  AllocationValidationResult,
  PlanningSnapshot,
  ProductAllocationMetric,
  ValidationIssue,
} from "@/lib/schemas/domain";
import { checkRequestEligibility } from "./strategies";

/**
 * Independent allocation validator.
 * Verifies every hard operational invariant regardless of which strategy or caller produced the plan.
 */
export function validateAllocationPlan(
  snapshot: PlanningSnapshot,
  allocations: AllocationItemResult[],
  productMetrics: ProductAllocationMetric[]
): AllocationValidationResult {
  const issues: ValidationIssue[] = [];
  let inventoryConserved = true;
  let noNegativeStock = true;
  let constraintsRespected = true;
  let prioritiesRespected = true;

  const productMap = new Map(snapshot.products.map((p) => [p.id, p]));
  const householdMap = new Map(snapshot.households.map((h) => [h.id, h]));

  // 1. Validate individual allocation lines
  const allocatedByProduct = new Map<string, number>();

  for (const item of allocations) {
    if (!Number.isInteger(item.allocatedQuantity) || item.allocatedQuantity < 0) {
      noNegativeStock = false;
      issues.push({
        code: "INVALID_QUANTITY",
        severity: "ERROR",
        message: `Allocation quantity for ${item.householdCode} / ${item.productName} must be a non-negative integer`,
        entityId: item.requestLineId,
      });
    }

    if (item.allocatedQuantity > item.outstandingDemand) {
      issues.push({
        code: "OVER_DEMAND",
        severity: "ERROR",
        message: `Allocated ${item.allocatedQuantity} exceeds outstanding demand ${item.outstandingDemand} for ${item.householdCode} / ${item.productName}`,
        entityId: item.requestLineId,
      });
    }

    const household = householdMap.get(item.householdId);
    const product = productMap.get(item.productId);
    const requestLine = household?.requests.find((r) => r.id === item.requestLineId);

    if (item.allocatedQuantity > 0) {
      if (!household || !product || !requestLine) {
        constraintsRespected = false;
        issues.push({
          code: "INVALID_REFERENCE",
          severity: "ERROR",
          message: `Allocation references missing household, product, or request line`,
          entityId: item.requestLineId,
        });
      } else {
        const check = checkRequestEligibility(household, requestLine, product);
        if (!check.eligible) {
          constraintsRespected = false;
          issues.push({
            code: "CONSTRAINT_VIOLATION",
            severity: "ERROR",
            message: `Allocated to ineligible line (${item.householdCode} / ${item.productName}): ${check.blockedReason}`,
            entityId: item.requestLineId,
          });
        }
      }
    }

    allocatedByProduct.set(
      item.productId,
      (allocatedByProduct.get(item.productId) ?? 0) + item.allocatedQuantity
    );
  }

  // 2. Validate stock conservation & non-negative remaining stock per product
  for (const inv of snapshot.inventory) {
    const allocated = allocatedByProduct.get(inv.productId) ?? 0;
    const remaining = inv.availableStock - allocated;

    if (remaining < 0) {
      noNegativeStock = false;
      inventoryConserved = false;
      issues.push({
        code: "NEGATIVE_STOCK",
        severity: "ERROR",
        message: `Allocated ${allocated} exceeds available stock ${inv.availableStock} for ${inv.productName}`,
        entityId: inv.productId,
      });
    }

    const metric = productMetrics.find((m) => m.productId === inv.productId);
    if (metric) {
      if (metric.totalAllocated + metric.remainingStock !== metric.availableInventory) {
        inventoryConserved = false;
        issues.push({
          code: "CONSERVATION_MISMATCH",
          severity: "ERROR",
          message: `Conservation failed for ${inv.productName}: allocated(${metric.totalAllocated}) + remaining(${metric.remainingStock}) != available(${metric.availableInventory})`,
          entityId: inv.productId,
        });
      }
    }
  }

  // 3. Validate approved priority ordering per product:
  // A lower-priority household (larger priority number) must not receive a product
  // while an eligible higher-priority household (smaller priority number) still has unmet demand.
  const byProduct = new Map<string, AllocationItemResult[]>();
  for (const item of allocations) {
    if (item.blockedByConstraint) continue;
    const list = byProduct.get(item.productId) ?? [];
    list.push(item);
    byProduct.set(item.productId, list);
  }

  for (const [productId, lines] of byProduct.entries()) {
    for (const highLine of lines) {
      const highHh = householdMap.get(highLine.householdId);
      if (!highHh || highLine.unfulfilledQuantity <= 0) continue;

      for (const lowLine of lines) {
        const lowHh = householdMap.get(lowLine.householdId);
        if (!lowHh) continue;
        if (
          lowHh.approvedPriority > highHh.approvedPriority &&
          lowLine.allocatedQuantity > 0
        ) {
          prioritiesRespected = false;
          issues.push({
            code: "PRIORITY_INVERSION",
            severity: "ERROR",
            message: `Priority inversion on product ${productId}: ${lowLine.householdCode} (priority ${lowHh.approvedPriority}) received ${lowLine.allocatedQuantity} while ${highLine.householdCode} (priority ${highHh.approvedPriority}) has ${highLine.unfulfilledQuantity} unmet`,
            entityId: productId,
          });
        }
      }
    }
  }

  const hasErrors = issues.some((i) => i.severity === "ERROR");

  return {
    valid: !hasErrors,
    inventoryConserved,
    noNegativeStock,
    constraintsRespected,
    prioritiesRespected,
    issues,
  };
}
