/** Wire shapes from API v1.2.2. JSON fields stay snake_case. */

import type { Kategori, SourceChannel, Sumber } from "@/lib/domain";

export interface Me {
  user_id: string;
  email: string;
  username: string;
  ai_consent_at?: string | null;
}

export interface SessionItem {
  id: string;
  device_label: string;
  created_at: string;
  last_seen_at: string;
  current: boolean;
}

export interface AuditEntry {
  changed_at: string;
  field: string;
  old_value: string;
  new_value: string;
}

export interface Profile {
  id: string;
  user_id: string;
  tax_year: number;
  name: string;
  entity_type: string;
  nib_status: "has_nib" | "no_nib" | "unknown" | string;
  nib_masked: string | null;
  kbli_code: string;
  business_description: string;
  marital_status: "yes" | "no" | "unknown" | string;
  spouse_tax_status: "unmarried" | "separate" | "joint" | "unknown";
  spouse_aggregation_active: boolean;
  has_selected_article_17: boolean | null;
  has_sole_proprietor_company: boolean | null;
  receives_salary: boolean | null;
  is_new_taxpayer_current_year: boolean | null;
  version: number;
  spouse_current_usaha_idr: number;
  spouse_current_pekerjaan_bebas_idr: number;
  spouse_current_already_final_idr: number;
  prior_user_usaha_idr: number | null;
  prior_user_pekerjaan_bebas_idr: number | null;
  prior_user_already_final_idr: number | null;
  prior_spouse_usaha_idr: number | null;
  prior_spouse_pekerjaan_bebas_idr: number | null;
  prior_spouse_already_final_idr: number | null;
  audit_trail: AuditEntry[];
}

export interface ProfileUpdate {
  version: number;
  name: string;
  entity_type: "orang_pribadi";
  nib_status: string;
  nib_last_4: string | null;
  kbli_code: string;
  business_description: string;
  marital_status: string;
  spouse_tax_status: "unmarried" | "separate" | "joint" | "unknown";
  spouse_aggregation_active: boolean;
  has_selected_article_17: boolean | null;
  has_sole_proprietor_company: boolean | null;
  receives_salary: boolean | null;
  is_new_taxpayer_current_year: boolean | null;
  spouse_current_usaha_idr: number;
  spouse_current_pekerjaan_bebas_idr: number;
  spouse_current_already_final_idr: number;
  prior_user_usaha_idr: number | null;
  prior_user_pekerjaan_bebas_idr: number | null;
  prior_user_already_final_idr: number | null;
  prior_spouse_usaha_idr: number | null;
  prior_spouse_pekerjaan_bebas_idr: number | null;
  prior_spouse_already_final_idr: number | null;
}

export interface Classification {
  category: Kategori;
  source: Sumber;
  confidence: number;
  rule_id: string;
  requires_clarification: boolean;
}

export interface Transaction {
  id: string;
  version: number;
  tx_date: string;
  client_name: string;
  invoice_no: string | null;
  amount_idr: number;
  withheld_tax_amount_idr: number;
  source_channel: SourceChannel;
  category: Kategori;
  source: Sumber;
  description: string;
  receipt_image_id?: string | null;
  /** Always sent. `requires_clarification` is the "not classified yet" signal, not `confidence`. */
  classification: Classification;
}

export interface TransactionList {
  items: Transaction[];
  pagination: {
    current_page: number;
    per_page: number;
    total_items: number;
    total_pages: number;
  };
}

export interface TransactionCreate {
  amount_idr: number;
  tx_date: string;
  client_name: string;
  description: string;
  invoice_no?: string;
  withheld_tax_amount_idr: number;
  source_channel: SourceChannel;
}

export interface Clarification {
  transaction_id: string;
  /** The placeholder category the row was stored with, not a determination. */
  provisional_category: Kategori;
  question: string;
  options: { value: Kategori; label: string }[];
}

export interface AuditEvent {
  timestamp: string;
  source: string;
  rule_id?: string;
  citation?: string;
  assigned_category?: string;
  old_category?: string;
  new_category?: string;
  note?: string;
  ytd_usaha_omzet_before_idr?: number;
  ytd_usaha_omzet_after_idr?: number;
  ruleset_id?: string;
  effective_date?: string;
}

export interface Dashboard {
  metadata: {
    ruleset_id: string;
    effective_date: string;
    as_of_date?: string | null;
    rounding_rule: string;
    disclaimer: string;
  };
  thresholds: {
    pita_500_juta: {
      limit_idr: number;
      ytd_usaha_omzet_idr: number;
      remaining_free_band_idr: number;
      /** Provisional turnover excluded from `ytd_usaha_omzet_idr`. */
      provisional_omzet_idr: number;
      split_month: string | null;
      annotation: string;
    };
    eligibility_prior_year_cap_4_8m: {
      limit_idr: number;
      combined_prior_year_gross_idr: number;
      resolution_source: string;
      status: string;
    };
    monitoring_current_year_cap_4_8m: {
      limit_idr: number;
      cap_warning_percent: number;
      cap_warning: boolean;
      ytd_usaha_omzet_idr: number;
      ytd_pekerjaan_bebas_omzet_idr: number;
      ytd_already_final_omzet_idr: number;
      spouse_current_year_usaha_omzet_idr: number;
      spouse_current_year_pekerjaan_bebas_omzet_idr: number;
      spouse_current_year_already_final_omzet_idr: number;
      ytd_combined_gross_idr: number;
      /** Provisional turnover excluded from `ytd_usaha_omzet_idr`. */
      provisional_usaha_omzet_idr: number;
      next_year_ineligible: boolean;
    };
    pasal_58: {
      spouse_aggregation_active: boolean;
      badge_label: string;
    };
  };
  monthly_summaries: MonthSummary[];
}

/** Dashboard row for one month. Not the snapshot: no version, status, or ruleset id. */
export interface MonthSummary {
  month: string;
  scheme_eligibility_status: string;
  usaha_omzet_idr: number;
  porsi_bebas_idr: number;
  porsi_kena_idr: number;
  tax_0_5_pct_idr: number;
  withheld_tax_idr: number;
  sisa_bayar_idr: number;
  overwithheld_excess_idr: number;
  overwithheld_status: string;
  pekerjaan_bebas_omzet_idr: number;
  already_final_omzet_idr: number;
  non_object_omzet_idr: number;
  input_hash: string;
  annotation?: string;
}

/**
 * Active month snapshot from `GET /tax/snapshots/{tax_year}/{month}` (FR-47).
 * One berlaku row. This is not `MonthSummary` and it is not version history.
 */
export interface MonthSnapshot {
  month: string;
  version: number;
  status: string;
  ruleset_id: string;
  effective_date: string;
  rounding_rule: string;
  scheme_eligibility_status: string;
  next_year_ineligible: boolean;
  prior_year_resolution_source: string;
  input_hash: string;
  usaha_omzet_idr: number;
  porsi_bebas_idr: number;
  porsi_kena_idr: number;
  tax_0_5_pct_idr: number;
  withheld_tax_idr: number;
  sisa_bayar_idr: number;
  overwithheld_excess_idr: number;
  overwithheld_status: string;
  pekerjaan_bebas_omzet_idr: number;
  already_final_omzet_idr: number;
  non_object_omzet_idr: number;
  annotation: string;
  disclaimer: string;
}

export interface Guidance {
  ruleset_id: string;
  effective_date: string;
  disclaimer: string;
  items: { id: string; text: string; citation: string }[];
}

export interface Recap {
  total_usaha_omzet_idr: number;
  total_porsi_bebas_idr: number;
  total_porsi_kena_idr: number;
  total_tax_0_5_pct_idr: number;
  total_withheld_tax_idr: number;
  total_sisa_bayar_idr: number;
  total_pekerjaan_bebas_omzet_idr: number;
  kap_kjs: string;
  kap_kjs_label: string | null;
  scheme_eligibility_status: string;
  next_year_ineligible: boolean;
  disclaimer?: string;
}

export interface QuotaCounter {
  used: number;
  limit: number;
  status: "active" | "exhausted" | string;
}

export interface Quotas {
  month_key: string;
  timezone: string;
  reset_timestamp_utc: string;
  ai_classification: QuotaCounter;
  assistant_chat: QuotaCounter;
}

export interface SubscriptionStatus {
  subscription_tier: "gratis" | "pending" | "berbayar" | "kedaluwarsa" | string;
  paid_flag: boolean;
  valid_until_utc: string | null;
  valid_until_local: string | null;
  payment_environment?: "sandbox" | "production";
  available_plans: { plan_id: string; duration_days?: number; price_idr?: number }[];
}

export interface SubscriptionOrder {
  order_id: string;
  plan_id?: string;
  amount_idr: number;
  status: string;
  payment_url?: string;
  expires_at_utc?: string;
  created_at?: string;
}

export interface AssistantAnswer {
  answer: string;
  citations: string[];
  quota_remaining: number;
}
