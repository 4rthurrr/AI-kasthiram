export const PUBLIC_INBOX_STORAGE_KEY = "reliefkit_public_inbox_v1";

export interface LocalPublicSubmission {
  id: string;
  ticket_code: string;
  language: "en" | "si" | "ta";
  household_size: number;
  message_text: string;
  requested_items: Array<{
    sku: string;
    productId?: string | null;
    label: string;
    quantity: number;
    unit: string;
    isCustom?: boolean;
    category?: string;
  }>;
  no_cooking_facilities: boolean;
  needs_infant_diapers_size: "M" | "L" | null;
  status: "PENDING" | "APPROVED" | "DISMISSED";
  created_at: string;
}
