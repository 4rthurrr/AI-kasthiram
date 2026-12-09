import type {
  AuditEvent,
  Household,
  InventoryBalance,
  PlanningSnapshot,
  Product,
  ProductCategory,
  ReliefKit,
  StrategyId,
  VerificationStatus,
} from "@/lib/schemas/domain";
import type { AuthorizedSession } from "@/lib/security/auth";

export async function fetchCentreSnapshot(
  session: AuthorizedSession
): Promise<{
  snapshot: PlanningSnapshot;
  kits: ReliefKit[];
  auditEvents: AuditEvent[];
  recentDonationsCount: number;
}> {
  const { supabase, centreId, centreName } = session;

  const [
    balancesRes,
    householdsRes,
    requestsRes,
    constraintsRes,
    kitsRes,
    kitItemsRes,
    auditRes,
    batchesRes,
  ] = await Promise.all([
    supabase.rpc("get_inventory_balances", { p_centre_id: centreId }),
    supabase
      .from("households")
      .select("*")
      .eq("centre_id", centreId)
      .order("request_order", { ascending: true }),
    supabase.from("household_requests").select("*").eq("centre_id", centreId),
    supabase.from("household_constraints").select("*").eq("centre_id", centreId),
    supabase
      .from("relief_kits")
      .select("*")
      .eq("centre_id", centreId)
      .order("created_at", { ascending: false }),
    supabase.from("relief_kit_items").select("*").eq("centre_id", centreId),
    supabase
      .from("audit_events")
      .select("*")
      .eq("centre_id", centreId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("donation_batches")
      .select("id", { count: "exact", head: true })
      .eq("centre_id", centreId)
      .eq("verification_status", "CONFIRMED"),
  ]);

  if (balancesRes.error) {
    throw new Error(`Failed to fetch inventory balances: ${balancesRes.error.message}`);
  }

  const rawBalances = (balancesRes.data ?? []) as Array<{
    product_id: string;
    sku: string;
    product_name: string;
    category: string;
    distribution_unit: string;
    package_quantity: number;
    base_unit: string;
    requires_cooking: boolean;
    compatibility_tag: string | null;
    confirmed_stock: number;
    reserved_stock: number;
    distributed_stock: number;
    available_stock: number;
    rejected_stock: number;
    inventory_version: number;
  }>;

  const inventoryVersion = rawBalances[0]?.inventory_version ?? 1;

  const products: Product[] = rawBalances.map((b) => ({
    id: b.product_id,
    centreId,
    sku: b.sku,
    name: b.product_name,
    category: b.category as ProductCategory,
    distributionUnit: b.distribution_unit,
    packageQuantity: Number(b.package_quantity),
    baseUnit: b.base_unit,
    requiresCooking: Boolean(b.requires_cooking),
    compatibilityTag: b.compatibility_tag,
    active: true,
  }));

  const inventory: InventoryBalance[] = rawBalances.map((b) => ({
    productId: b.product_id,
    productName: b.product_name,
    sku: b.sku,
    category: b.category as ProductCategory,
    distributionUnit: b.distribution_unit,
    packageQuantity: Number(b.package_quantity),
    baseUnit: b.base_unit,
    requiresCooking: Boolean(b.requires_cooking),
    compatibilityTag: b.compatibility_tag,
    confirmedStock: Number(b.confirmed_stock),
    reservedStock: Number(b.reserved_stock),
    distributedStock: Number(b.distributed_stock),
    availableStock: Number(b.available_stock),
    expiredOrRejectedStock: Number(b.rejected_stock),
  }));

  const productMap = new Map(products.map((p) => [p.id, p]));

  const requestsData = requestsRes.data ?? [];
  const constraintsData = constraintsRes.data ?? [];

  const households: Household[] = (householdsRes.data ?? []).map((h) => ({
    id: h.id,
    centreId: h.centre_id,
    householdCode: h.household_code,
    reportedHouseholdSize: h.reported_household_size,
    requestOrder: h.request_order,
    approvedPriority: h.approved_priority,
    requestStatus: h.request_status,
    notes: h.notes ?? undefined,
    requests: requestsData
      .filter((r) => r.household_id === h.id)
      .map((r) => ({
        id: r.id,
        householdId: r.household_id,
        productId: r.product_id,
        requestedQuantity: r.requested_quantity,
        fulfilledQuantity: r.fulfilled_quantity,
        reservedQuantity: r.reserved_quantity,
        distributionUnit: r.distribution_unit,
        compatibilityTag: r.compatibility_tag,
        sourceEvidence: r.source_evidence ?? "",
        confirmationStatus: r.confirmation_status as VerificationStatus,
      })),
    constraints: constraintsData
      .filter((c) => c.household_id === h.id)
      .map((c) => ({
        id: c.id,
        householdId: c.household_id,
        constraintType: c.constraint_type,
        label: c.label,
        excludedCategories: [],
        excludedRequiresCooking: Boolean(c.excluded_requires_cooking),
        requiredCompatibilityTags: c.required_compatibility_tags ?? [],
        sourceEvidence: c.source_evidence ?? "",
        approved: Boolean(c.approved),
      })),
  }));

  const householdMap = new Map(households.map((h) => [h.id, h]));
  const kitItemsData = kitItemsRes.data ?? [];

  const kits: ReliefKit[] = (kitsRes.data ?? []).map((k) => {
    const hh = householdMap.get(k.household_id);
    const items = kitItemsData
      .filter((ki) => ki.kit_id === k.id)
      .map((ki) => {
        const prod = productMap.get(ki.product_id);
        return {
          id: ki.id,
          kitId: ki.kit_id,
          productId: ki.product_id,
          productName: prod?.name ?? "Unknown Product",
          quantity: ki.quantity,
          distributionUnit: prod?.distributionUnit ?? "unit",
          packageQuantity: prod?.packageQuantity ?? 1,
          baseUnit: prod?.baseUnit ?? "unit",
          packedChecked: Boolean(ki.packed_checked),
        };
      });

    const outstandingItems = (hh?.requests ?? [])
      .filter((r) => r.confirmationStatus === "CONFIRMED")
      .map((r) => {
        const shortage = Math.max(
          0,
          r.requestedQuantity - r.fulfilledQuantity - r.reservedQuantity
        );
        const prod = productMap.get(r.productId);
        return {
          productId: r.productId,
          productName: prod?.name ?? "Product",
          shortageQuantity: shortage,
          distributionUnit: prod?.distributionUnit ?? r.distributionUnit,
          packageQuantity: prod?.packageQuantity ?? 1,
          baseUnit: prod?.baseUnit ?? "unit",
        };
      })
      .filter((o) => o.shortageQuantity > 0);

    return {
      id: k.id,
      centreId: k.centre_id,
      allocationRunId: k.allocation_run_id,
      householdId: k.household_id,
      householdCode: hh?.householdCode ?? "HH-?",
      status: k.status,
      strategyId: k.strategy_id as StrategyId,
      createdAt: k.created_at,
      updatedAt: k.updated_at,
      items,
      outstandingItems,
    };
  });

  const auditEvents: AuditEvent[] = (auditRes.data ?? []).map((a) => ({
    id: a.id,
    centreId: a.centre_id,
    actorLabel: a.actor_label,
    action: a.action,
    entityType: a.entity_type,
    entityId: a.entity_id,
    metadata: (a.metadata ?? {}) as Record<string, unknown>,
    createdAt: a.created_at,
  }));

  return {
    snapshot: {
      centreId,
      centreName,
      inventoryVersion,
      capturedAt: new Date().toISOString(),
      products,
      inventory,
      households,
    },
    kits,
    auditEvents,
    recentDonationsCount: batchesRes.count ?? 0,
  };
}
