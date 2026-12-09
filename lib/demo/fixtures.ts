import type {
  AuditEvent,
  Household,
  InventoryBalance,
  PlanningSnapshot,
  Product,
  ReliefKit,
} from "@/lib/schemas/domain";
import type {
  DonationExtractionResponse,
  HouseholdExtractionResponse,
  MultilingualAppealResponse,
} from "@/lib/schemas/ai";

export const DEMO_CENTRE_ID = "11111111-1111-4111-8111-111111111111";

export const PRODUCT_IDS = {
  RICE: "11111111-0001-4000-8000-000000000001",
  WATER: "11111111-0001-4000-8000-000000000002",
  BISCUITS: "11111111-0001-4000-8000-000000000003",
  SOAP: "11111111-0001-4000-8000-000000000004",
  DIAPERS_M: "11111111-0001-4000-8000-000000000005",
  DIAPERS_L: "11111111-0001-4000-8000-000000000006",
} as const;

export const DEMO_PRODUCTS: Product[] = [
  {
    id: PRODUCT_IDS.RICE,
    centreId: DEMO_CENTRE_ID,
    sku: "RICE-1KG",
    name: "White Samba Rice (1 kg sealed packet)",
    category: "STAPLE_FOOD",
    distributionUnit: "1 kg packet",
    packageQuantity: 1,
    baseUnit: "kg",
    requiresCooking: true,
    compatibilityTag: null,
    active: true,
  },
  {
    id: PRODUCT_IDS.WATER,
    centreId: DEMO_CENTRE_ID,
    sku: "WATER-500ML",
    name: "Bottled Drinking Water (500 ml sealed)",
    category: "DRINKING_WATER",
    distributionUnit: "500 ml bottle",
    packageQuantity: 0.5,
    baseUnit: "L",
    requiresCooking: false,
    compatibilityTag: null,
    active: true,
  },
  {
    id: PRODUCT_IDS.BISCUITS,
    centreId: DEMO_CENTRE_ID,
    sku: "BISC-PKT",
    name: "Cream Cracker Biscuits (Ready-to-eat)",
    category: "READY_TO_EAT",
    distributionUnit: "packet",
    packageQuantity: 1,
    baseUnit: "packet",
    requiresCooking: false,
    compatibilityTag: null,
    active: true,
  },
  {
    id: PRODUCT_IDS.SOAP,
    centreId: DEMO_CENTRE_ID,
    sku: "SOAP-BAR",
    name: "Antiseptic Hygiene Soap",
    category: "HYGIENE",
    distributionUnit: "bar",
    packageQuantity: 1,
    baseUnit: "bar",
    requiresCooking: false,
    compatibilityTag: null,
    active: true,
  },
  {
    id: PRODUCT_IDS.DIAPERS_M,
    centreId: DEMO_CENTRE_ID,
    sku: "DIAPER-M",
    name: "Infant Diapers — Size M",
    category: "INFANT_CARE",
    distributionUnit: "piece",
    packageQuantity: 1,
    baseUnit: "piece",
    requiresCooking: false,
    compatibilityTag: "diaper-size-m",
    active: true,
  },
  {
    id: PRODUCT_IDS.DIAPERS_L,
    centreId: DEMO_CENTRE_ID,
    sku: "DIAPER-L",
    name: "Infant Diapers — Size L",
    category: "INFANT_CARE",
    distributionUnit: "piece",
    packageQuantity: 1,
    baseUnit: "piece",
    requiresCooking: false,
    compatibilityTag: "diaper-size-l",
    active: true,
  },
];

export function createInitialDemoInventory(): InventoryBalance[] {
  return [
    {
      productId: PRODUCT_IDS.RICE,
      productName: "White Samba Rice (1 kg sealed packet)",
      sku: "RICE-1KG",
      category: "STAPLE_FOOD",
      distributionUnit: "1 kg packet",
      packageQuantity: 1,
      baseUnit: "kg",
      requiresCooking: true,
      compatibilityTag: null,
      confirmedStock: 20,
      reservedStock: 0,
      distributedStock: 0,
      availableStock: 20,
      expiredOrRejectedStock: 0,
    },
    {
      productId: PRODUCT_IDS.WATER,
      productName: "Bottled Drinking Water (500 ml sealed)",
      sku: "WATER-500ML",
      category: "DRINKING_WATER",
      distributionUnit: "500 ml bottle",
      packageQuantity: 0.5,
      baseUnit: "L",
      requiresCooking: false,
      compatibilityTag: null,
      confirmedStock: 24,
      reservedStock: 0,
      distributedStock: 0,
      availableStock: 24,
      expiredOrRejectedStock: 0,
    },
    {
      productId: PRODUCT_IDS.BISCUITS,
      productName: "Cream Cracker Biscuits (Ready-to-eat)",
      sku: "BISC-PKT",
      category: "READY_TO_EAT",
      distributionUnit: "packet",
      packageQuantity: 1,
      baseUnit: "packet",
      requiresCooking: false,
      compatibilityTag: null,
      confirmedStock: 10,
      reservedStock: 0,
      distributedStock: 0,
      availableStock: 10,
      expiredOrRejectedStock: 0,
    },
    {
      productId: PRODUCT_IDS.SOAP,
      productName: "Antiseptic Hygiene Soap",
      sku: "SOAP-BAR",
      category: "HYGIENE",
      distributionUnit: "bar",
      packageQuantity: 1,
      baseUnit: "bar",
      requiresCooking: false,
      compatibilityTag: null,
      confirmedStock: 8,
      reservedStock: 0,
      distributedStock: 0,
      availableStock: 8,
      expiredOrRejectedStock: 0,
    },
    {
      productId: PRODUCT_IDS.DIAPERS_M,
      productName: "Infant Diapers — Size M",
      sku: "DIAPER-M",
      category: "INFANT_CARE",
      distributionUnit: "piece",
      packageQuantity: 1,
      baseUnit: "piece",
      requiresCooking: false,
      compatibilityTag: "diaper-size-m",
      confirmedStock: 20,
      reservedStock: 0,
      distributedStock: 0,
      availableStock: 20,
      expiredOrRejectedStock: 0,
    },
    {
      productId: PRODUCT_IDS.DIAPERS_L,
      productName: "Infant Diapers — Size L",
      sku: "DIAPER-L",
      category: "INFANT_CARE",
      distributionUnit: "piece",
      packageQuantity: 1,
      baseUnit: "piece",
      requiresCooking: false,
      compatibilityTag: "diaper-size-l",
      confirmedStock: 0,
      reservedStock: 0,
      distributedStock: 0,
      availableStock: 0,
      expiredOrRejectedStock: 0,
    },
  ];
}

export function createInitialDemoHouseholds(): Household[] {
  return [
    {
      id: "11111111-0003-4000-8000-000000000001",
      centreId: DEMO_CENTRE_ID,
      householdCode: "HH-A",
      reportedHouseholdSize: 4,
      requestOrder: 1,
      approvedPriority: 2,
      requestStatus: "CONFIRMED",
      notes: "Synthetic household with infant requiring Size M diapers",
      requests: [
        {
          id: "req-a-rice",
          householdId: "11111111-0003-4000-8000-000000000001",
          productId: PRODUCT_IDS.RICE,
          requestedQuantity: 5,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "1 kg packet",
          compatibilityTag: null,
          sourceEvidence: "Verified Sinhala/English intake: 5 kg rice",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-a-water",
          householdId: "11111111-0003-4000-8000-000000000001",
          productId: PRODUCT_IDS.WATER,
          requestedQuantity: 8,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 4 L drinking water (8 × 500 ml)",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-a-biscuits",
          householdId: "11111111-0003-4000-8000-000000000001",
          productId: PRODUCT_IDS.BISCUITS,
          requestedQuantity: 2,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "packet",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 2 biscuit packets",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-a-soap",
          householdId: "11111111-0003-4000-8000-000000000001",
          productId: PRODUCT_IDS.SOAP,
          requestedQuantity: 2,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "bar",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 2 soap bars",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-a-diapers",
          householdId: "11111111-0003-4000-8000-000000000001",
          productId: PRODUCT_IDS.DIAPERS_M,
          requestedQuantity: 10,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "piece",
          compatibilityTag: "diaper-size-m",
          sourceEvidence: "Explicitly specified 10 Size M infant diapers",
          confirmationStatus: "CONFIRMED",
        },
      ],
      constraints: [
        {
          id: "con-a-diapers",
          householdId: "11111111-0003-4000-8000-000000000001",
          constraintType: "PRODUCT_COMPATIBILITY",
          label: "Infant diapers must be Size M only",
          excludedCategories: [],
          excludedRequiresCooking: false,
          requiredCompatibilityTags: ["diaper-size-m"],
          sourceEvidence: "Explicitly requested Size M infant diapers",
          approved: true,
        },
      ],
    },
    {
      id: "11111111-0003-4000-8000-000000000002",
      centreId: DEMO_CENTRE_ID,
      householdCode: "HH-B",
      reportedHouseholdSize: 5,
      requestOrder: 2,
      approvedPriority: 2,
      requestStatus: "CONFIRMED",
      notes: "Synthetic household reporting no cooking facilities due to flooding",
      requests: [
        {
          id: "req-b-water",
          householdId: "11111111-0003-4000-8000-000000000002",
          productId: PRODUCT_IDS.WATER,
          requestedQuantity: 12,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "Verified Tamil/English intake: 6 L water (12 × 500 ml)",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-b-biscuits",
          householdId: "11111111-0003-4000-8000-000000000002",
          productId: PRODUCT_IDS.BISCUITS,
          requestedQuantity: 6,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "packet",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 6 ready-to-eat biscuit packets",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-b-soap",
          householdId: "11111111-0003-4000-8000-000000000002",
          productId: PRODUCT_IDS.SOAP,
          requestedQuantity: 3,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "bar",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 3 hygiene soap bars",
          confirmationStatus: "CONFIRMED",
        },
      ],
      constraints: [
        {
          id: "con-b-nocook",
          householdId: "11111111-0003-4000-8000-000000000002",
          constraintType: "NO_COOKING_FACILITIES",
          label: "No cooking facilities — exclude uncooked staples",
          excludedCategories: [],
          excludedRequiresCooking: true,
          requiredCompatibilityTags: [],
          sourceEvidence:
            "Household explicitly stated kitchen flooded; cannot cook raw rice",
          approved: true,
        },
      ],
    },
    {
      id: "11111111-0003-4000-8000-000000000003",
      centreId: DEMO_CENTRE_ID,
      householdCode: "HH-C",
      reportedHouseholdSize: 6,
      requestOrder: 3,
      approvedPriority: 2,
      requestStatus: "CONFIRMED",
      notes: "Synthetic household requesting staple rations, water, and hygiene",
      requests: [
        {
          id: "req-c-rice",
          householdId: "11111111-0003-4000-8000-000000000003",
          productId: PRODUCT_IDS.RICE,
          requestedQuantity: 10,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "1 kg packet",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 10 kg rice",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-c-water",
          householdId: "11111111-0003-4000-8000-000000000003",
          productId: PRODUCT_IDS.WATER,
          requestedQuantity: 12,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 6 L water (12 × 500 ml)",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-c-biscuits",
          householdId: "11111111-0003-4000-8000-000000000003",
          productId: PRODUCT_IDS.BISCUITS,
          requestedQuantity: 2,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "packet",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 2 biscuit packets",
          confirmationStatus: "CONFIRMED",
        },
        {
          id: "req-c-soap",
          householdId: "11111111-0003-4000-8000-000000000003",
          productId: PRODUCT_IDS.SOAP,
          requestedQuantity: 3,
          fulfilledQuantity: 0,
          reservedQuantity: 0,
          distributionUnit: "bar",
          compatibilityTag: null,
          sourceEvidence: "Verified intake: 3 soap bars",
          confirmationStatus: "CONFIRMED",
        },
      ],
      constraints: [],
    },
  ];
}

export function createInitialDemoSnapshot(): PlanningSnapshot {
  return {
    centreId: DEMO_CENTRE_ID,
    centreName: "Kelaniya Community Hall Relief Station (Synthetic Demo)",
    inventoryVersion: 1,
    capturedAt: "2026-12-09T08:00:00.000Z",
    products: DEMO_PRODUCTS,
    inventory: createInitialDemoInventory(),
    households: createInitialDemoHouseholds(),
  };
}

export function createInitialDemoKits(): ReliefKit[] {
  return [];
}

export function createInitialDemoAudit(): AuditEvent[] {
  return [
    {
      id: "audit-seed-1",
      centreId: DEMO_CENTRE_ID,
      actorLabel: "System Seed",
      action: "SCENARIO_LOADED",
      entityType: "relief_centre",
      entityId: DEMO_CENTRE_ID,
      metadata: {
        scenario: "Section 15 Synthetic Flood-Relief Scenario",
        note: "Synthetic demonstration quantities — not official humanitarian ration guidelines",
      },
      createdAt: "2026-12-09T08:00:00.000Z",
    },
  ];
}

// =============================================================================
// RECORDED DEMO EXTRACTION FIXTURES (Clearly labeled as RECORDED_DEMO in UI)
// =============================================================================

export const RECORDED_DONATION_FIXTURE: DonationExtractionResponse = {
  items: [
    {
      productName: "Bottled Drinking Water (500 ml sealed)",
      normalizedCategory: "DRINKING_WATER",
      visibleQuantity: 8,
      packageSize: 0.5,
      measurementUnit: "L",
      distributionUnit: "500 ml bottle",
      visibleExpiry: "2027-06-30",
      observableCondition: "GOOD",
      compatibilityTag: null,
      sourceObservation:
        "Recorded fixture: 8 sealed 500 ml PET water bottles visibly arranged in shrink-wrapped row on packing table",
      uncertainty: "LOW",
      missingInformation: [],
      boundingBox: { ymin: 180, xmin: 90, ymax: 760, xmax: 480 },
    },
    {
      productName: "Cream Cracker Biscuits (Ready-to-eat)",
      normalizedCategory: "READY_TO_EAT",
      visibleQuantity: 4,
      packageSize: 1,
      measurementUnit: "packet",
      distributionUnit: "packet",
      visibleExpiry: null,
      observableCondition: "GOOD",
      compatibilityTag: null,
      sourceObservation:
        "Recorded fixture: 4 sealed family biscuit packets stacked right of bottles; expiry date stamp occluded on underside",
      uncertainty: "MEDIUM",
      missingInformation: ["Expiry date not visible in image — verify manually"],
      boundingBox: { ymin: 260, xmin: 530, ymax: 780, xmax: 890 },
    },
  ],
  sceneSummary:
    "Recorded demonstration fixture simulating a mixed walk-in donation drop-off (8 × 500 ml water bottles + 4 ready-to-eat biscuit packets).",
  warnings: [
    "RECORDED DEMO FIXTURE: Switch to Authenticated Live Mode with a configured GEMINI_API_KEY to run live Gemini Vision inference on your own photo.",
  ],
  requiresManualCountCheck: true,
};

export const RECORDED_HOUSEHOLD_SAMPLES: Record<
  "SINHALA" | "TAMIL" | "CODEMIX",
  { label: string; input: string; extraction: HouseholdExtractionResponse }
> = {
  SINHALA: {
    label: "Sinhala — Flooded Kitchen (No Cooking)",
    input:
      "අපේ ගෙදර පස් දෙනෙක් ඉන්නවා. ගංවතුර නිසා කුස්සිය යටවෙලා උයන්න බැහැ. බොන්න වතුර ලීටර් 4ක් (500ml බෝතල් 8ක්), බිස්කට් පැකට් 4ක් සහ සබන් කැට 2ක් ඕනේ. අමු හාල් එපා.",
    extraction: {
      detectedLanguage: "Sinhala (si-LK)",
      suggestedHouseholdCode: "HH-D",
      explicitlyReportedHouseholdSize: 5,
      requestedItems: [
        {
          productName: "Bottled Drinking Water (500 ml sealed)",
          normalizedCategory: "DRINKING_WATER",
          requestedQuantity: 8,
          unit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "බොන්න වතුර ලීටර් 4ක් (500ml බෝතල් 8ක්) — 4 L water (8 bottles)",
          uncertainty: "LOW",
        },
        {
          productName: "Cream Cracker Biscuits (Ready-to-eat)",
          normalizedCategory: "READY_TO_EAT",
          requestedQuantity: 4,
          unit: "packet",
          compatibilityTag: null,
          sourceEvidence: "බිස්කට් පැකට් 4ක් — 4 biscuit packets",
          uncertainty: "LOW",
        },
        {
          productName: "Antiseptic Hygiene Soap",
          normalizedCategory: "HYGIENE",
          requestedQuantity: 2,
          unit: "bar",
          compatibilityTag: null,
          sourceEvidence: "සබන් කැට 2ක් — 2 soap bars",
          uncertainty: "LOW",
        },
      ],
      operationalConstraints: [
        {
          constraintType: "NO_COOKING_FACILITIES",
          label: "No cooking facilities — exclude uncooked staples",
          excludedRequiresCooking: true,
          requiredCompatibilityTag: null,
          sourceEvidence:
            "කුස්සිය යටවෙලා උයන්න බැහැ... අමු හාල් එපා (Kitchen flooded, cannot cook; no raw rice)",
        },
      ],
      ambiguities: [],
      clarificationQuestions: [
        "Confirm whether any infant or elderly-specific hygiene supplies are needed.",
      ],
      translatedEnglishSummary:
        "Household of 5 affected by flooding; kitchen submerged with no cooking access. Requests 4 L drinking water (8 × 500 ml), 4 ready-to-eat biscuit packets, and 2 soap bars; explicitly declines raw rice.",
    },
  },
  TAMIL: {
    label: "Tamil — Infant Diapers Size M + Dry Rations",
    input:
      "எங்கள் வீட்டில் 4 பேர் உள்ளனர். எங்களுக்கு 3 கிலோ அரிசி, 3 லீட்டர் குடிநீர் (6 x 500ml போத்தல்), மற்றும் கைக்குழந்தைக்கு Size M டயப்பர் 8 துண்டுகள் தேவை. Size L வேண்டாம்.",
    extraction: {
      detectedLanguage: "Tamil (ta-LK)",
      suggestedHouseholdCode: "HH-E",
      explicitlyReportedHouseholdSize: 4,
      requestedItems: [
        {
          productName: "White Samba Rice (1 kg sealed packet)",
          normalizedCategory: "STAPLE_FOOD",
          requestedQuantity: 3,
          unit: "1 kg packet",
          compatibilityTag: null,
          sourceEvidence: "3 கிலோ அரிசி — 3 kg rice",
          uncertainty: "LOW",
        },
        {
          productName: "Bottled Drinking Water (500 ml sealed)",
          normalizedCategory: "DRINKING_WATER",
          requestedQuantity: 6,
          unit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "3 லீட்டர் குடிநீர் (6 x 500ml போத்தல்) — 3 L drinking water",
          uncertainty: "LOW",
        },
        {
          productName: "Infant Diapers — Size M",
          normalizedCategory: "INFANT_CARE",
          requestedQuantity: 8,
          unit: "piece",
          compatibilityTag: "diaper-size-m",
          sourceEvidence: "கைக்குழந்தைக்கு Size M டயப்பர் 8 துண்டுகள் — 8 Size M infant diapers",
          uncertainty: "LOW",
        },
      ],
      operationalConstraints: [
        {
          constraintType: "PRODUCT_COMPATIBILITY",
          label: "Infant diapers must be Size M only (Size L declined)",
          excludedRequiresCooking: false,
          requiredCompatibilityTag: "diaper-size-m",
          sourceEvidence: "Size M டயப்பர்... Size L வேண்டாம்",
        },
      ],
      ambiguities: [],
      clarificationQuestions: [
        "Confirm whether soap or ready-to-eat items are also required.",
      ],
      translatedEnglishSummary:
        "Household of 4 requesting 3 kg rice, 3 L drinking water (6 × 500 ml), and 8 pieces of Size M infant diapers (explicitly declining Size L).",
    },
  },
  CODEMIX: {
    label: "Sinhala-English Code-Mix Message",
    input:
      "Api 3 denek innawa camp eke. Water bottles 6k (500ml) saha soap bars 2k denna puluwanda? Gas naha so rice cook karanna baha, biscuits 3 packets thibboth athi.",
    extraction: {
      detectedLanguage: "Sinhala-English Code-Mixed (Singlish)",
      suggestedHouseholdCode: "HH-F",
      explicitlyReportedHouseholdSize: 3,
      requestedItems: [
        {
          productName: "Bottled Drinking Water (500 ml sealed)",
          normalizedCategory: "DRINKING_WATER",
          requestedQuantity: 6,
          unit: "500 ml bottle",
          compatibilityTag: null,
          sourceEvidence: "Water bottles 6k (500ml)",
          uncertainty: "LOW",
        },
        {
          productName: "Antiseptic Hygiene Soap",
          normalizedCategory: "HYGIENE",
          requestedQuantity: 2,
          unit: "bar",
          compatibilityTag: null,
          sourceEvidence: "soap bars 2k",
          uncertainty: "LOW",
        },
        {
          productName: "Cream Cracker Biscuits (Ready-to-eat)",
          normalizedCategory: "READY_TO_EAT",
          requestedQuantity: 3,
          unit: "packet",
          compatibilityTag: null,
          sourceEvidence: "biscuits 3 packets",
          uncertainty: "LOW",
        },
      ],
      operationalConstraints: [
        {
          constraintType: "NO_COOKING_FACILITIES",
          label: "No gas/cooking access — exclude uncooked rice",
          excludedRequiresCooking: true,
          requiredCompatibilityTag: null,
          sourceEvidence: "Gas naha so rice cook karanna baha",
        },
      ],
      ambiguities: [],
      clarificationQuestions: [],
      translatedEnglishSummary:
        "Household of 3 at relief camp with no gas/cooking facilities. Requests 6 × 500 ml water bottles, 2 soap bars, and 3 biscuit packets.",
    },
  },
};

export function buildRecordedAppealFromShortages(
  shortages: Array<{
    productName: string;
    netShortage: number;
    distributionUnit: string;
    packageQuantity: number;
    baseUnit: string;
  }>,
  centreName: string
): MultilingualAppealResponse {
  const active = shortages.filter((s) => s.netShortage > 0);
  if (active.length === 0) {
    return {
      english: `${centreName}: All currently confirmed household requirements are covered by verified inventory. Thank you to all donors — no urgent product shortages remain at this moment.`,
      sinhala: `${centreName}: දැනට තහවුරු කර ඇති සියලුම පවුල් අවශ්‍යතා සඳහා ප්‍රමාණවත් තොග පවතී. සියලුම පරිත්‍යාගශීලීන්ට ස්තූතියි — මේ මොහොතේ හදිසි හිඟයක් නොමැත.`,
      tamil: `${centreName}: தற்போது உறுதிப்படுத்தப்பட்ட அனைத்து குடும்பத் தேவைகளுக்கும் போதுமான பொருட்கள் உள்ளன. அனைத்து நன்கொடையாளர்களுக்கும் நன்றி — தற்போது அவசரப் பற்றாக்குறை இல்லை.`,
      verifiedShortagesCited: ["0 unmet product shortages"],
      safetyDisclaimer:
        "Generated from verified ledger shortage totals (Public Demo Mode). Review before sharing externally.",
      modelId: "recorded-deterministic-template",
      mode: "RECORDED_DEMO",
    };
  }

  const linesEn = active.map(
    (s) =>
      `• ${s.productName}: ${s.netShortage} × ${s.distributionUnit} (${Number((s.netShortage * s.packageQuantity).toFixed(2))} ${s.baseUnit})`
  );
  const linesSi = active.map(
    (s) =>
      `• ${s.productName}: ${s.netShortage} (${s.distributionUnit}) — මුළු ${Number((s.netShortage * s.packageQuantity).toFixed(2))} ${s.baseUnit}`
  );
  const linesTa = active.map(
    (s) =>
      `• ${s.productName}: ${s.netShortage} (${s.distributionUnit}) — மொத்தம் ${Number((s.netShortage * s.packageQuantity).toFixed(2))} ${s.baseUnit}`
  );

  return {
    english: `Urgent Verified Supply Needs — ${centreName}\n\nBased on confirmed household requests and current verified inventory, we currently need:\n${linesEn.join("\n")}\n\nPlease donate only sealed, unexpired items matching the exact units above so volunteers can pack household relief kits immediately.`,
    sinhala: `හදිසි තහවුරු කළ ආධාර අවශ්‍යතා — ${centreName}\n\nතහවුරු කළ පවුල් ඉල්ලීම් සහ පවතින තොග අනුව, අපට දැනට අවශ්‍ය වන්නේ:\n${linesSi.join("\n")}\n\nස්වේච්ඡා සේවකයන්ට වහාම සහන මලු සකස් කළ හැකි වන පරිදි මුද්‍රා තැබූ, කල් ඉකුත් නොවූ භාණ්ඩ පමණක් පරිත්‍යාග කරන්න.`,
    tamil: `அவசர உறுதிப்படுத்தப்பட்ட உதவித் தேவைகள் — ${centreName}\n\nஉறுதிப்படுத்தப்பட்ட குடும்பக் கோரிக்கைகள் மற்றும் தற்போதைய இருப்பின் அடிப்படையில், எங்களுக்குத் தற்போது தேவைப்படுவது:\n${linesTa.join("\n")}\n\nதன்னார்வலர்கள் உடனடியாக நிவாரணப் பொதிகளைத் தயாரிக்க, சீல் செய்யப்பட்ட மற்றும் காலாவதியாகாத பொருட்களை மட்டும் வழங்குமாறு கேட்டுக்கொள்கிறோம்.`,
    verifiedShortagesCited: linesEn,
    safetyDisclaimer:
      "Public Demo Mode template built strictly from verified shortage figures. Authenticate in Live Mode to generate contextual multilingual copy via Gemini.",
    modelId: "recorded-deterministic-template",
    mode: "RECORDED_DEMO",
  };
}
