// thriftcycle category codes use public goodwill-style receiving examples.
export type CategoryCode = "B" | "S" | "C" | "M" | "L" | "E" | "EXT";

export const CATEGORY_LABELS: Record<CategoryCode, string> = {
  B: "Books",
  S: "Shoes",
  C: "Cloth",
  M: "Miscellaneous",
  L: "Linens",
  E: "Electrical",
  EXT: "Extension",
};

export const DEMO_REFERENCE_TIMESTAMP = "2026-04-18T15:42:00Z";

export type PickupPriority = "low" | "medium" | "high" | "critical";
export type SourceType = "demo" | "capture";
export type StaffOverrideReasonCode =
  | "condition_mismatch"
  | "merchandising_judgment"
  | "missing_tag_or_info"
  | "safety_or_damage_check"
  | "high_value_or_authenticity"
  | "manager_direction";
export type EcommerceHandoffStatus =
  | "pending_review"
  | "ready_for_handoff"
  | "suppressed";
export type EcommerceHandoffReviewStatus =
  | "ready_for_handoff"
  | "suppressed";
export type CaptureUploadMode = "preview" | "capture";
export type CaptureSource = "camera" | "file";
export type CaptureSessionStatus = "ready" | "connected" | "expired";

export const PICKUP_PRIORITY_THRESHOLDS = {
  medium: 60,
  high: 80,
  critical: 90,
} as const;

export const STAFF_OVERRIDE_REASON_LABELS: Record<
  StaffOverrideReasonCode,
  string
> = {
  condition_mismatch: "Condition mismatch",
  merchandising_judgment: "Merchandising judgment",
  missing_tag_or_info: "Missing tag or info",
  safety_or_damage_check: "Safety or damage check",
  high_value_or_authenticity: "High value or authenticity",
  manager_direction: "Manager direction",
};

export const ECOMMERCE_HANDOFF_STATUS_LABELS: Record<
  EcommerceHandoffStatus,
  string
> = {
  pending_review: "Pending Review",
  ready_for_handoff: "Ready for Handoff",
  suppressed: "Suppressed",
};

// condition grades
export type Condition =
  | "excellent"
  | "good"
  | "fair"
  | "damaged"
  | "unsafe_unknown";

// disposition routes
export type Route =
  | "sales_floor"
  | "ecommerce_candidate"
  | "outlet"
  | "textile_salvage"
  | "book_salvage"
  | "electronics_recycling"
  | "plastic_film_recycling"
  | "glass_recycling"
  | "rigid_plastic_recycling"
  | "paper_recycling"
  | "trash"
  | "reprocess"
  | "special_handling";

// human-readable route labels for the ui
export const ROUTE_LABELS: Record<Route, string> = {
  sales_floor: "Sales Floor",
  ecommerce_candidate: "E-Commerce Candidate",
  outlet: "Outlet",
  textile_salvage: "Textile Salvage",
  book_salvage: "Book Salvage",
  electronics_recycling: "Electronics Recycling",
  plastic_film_recycling: "Plastic Film Recycling",
  glass_recycling: "Glass Recycling",
  rigid_plastic_recycling: "Rigid Plastic Recycling",
  paper_recycling: "Paper Recycling",
  trash: "Disposal",
  reprocess: "Reprocess",
  special_handling: "Special Handling",
};

// route colors for badges/chips in the ui
export const ROUTE_COLORS: Record<Route, string> = {
  sales_floor: "border border-emerald-200 bg-emerald-50 text-emerald-900",
  ecommerce_candidate: "border border-sky-200 bg-sky-50 text-sky-900",
  outlet: "border border-amber-200 bg-amber-50 text-amber-900",
  textile_salvage: "border border-orange-200 bg-orange-50 text-orange-900",
  book_salvage: "border border-yellow-200 bg-yellow-50 text-yellow-900",
  electronics_recycling: "border border-violet-200 bg-violet-50 text-violet-900",
  plastic_film_recycling: "border border-teal-200 bg-teal-50 text-teal-900",
  glass_recycling: "border border-cyan-200 bg-cyan-50 text-cyan-900",
  rigid_plastic_recycling: "border border-indigo-200 bg-indigo-50 text-indigo-900",
  paper_recycling: "border border-lime-200 bg-lime-50 text-lime-900",
  trash: "border border-red-200 bg-red-50 text-red-900",
  reprocess: "border border-slate-200 bg-slate-100 text-slate-800",
  special_handling: "border border-rose-200 bg-rose-50 text-rose-900",
};

export type GaylordStatus =
  | "open"
  | "full"
  | "picked_up"
  | "processing"
  | "closed";
export type TagColor = "blue" | "purple" | "pink" | "green" | "yellow" | "orange";

// the six goodwill tag colors as actual css colors for rendering tag previews
export const TAG_COLOR_HEX: Record<TagColor, string> = {
  blue: "#2563eb",
  purple: "#7c3aed",
  pink: "#db2777",
  green: "#16a34a",
  yellow: "#ca8a04",
  orange: "#ea580c",
};

interface PredictionMetadata {
  prediction_id: string;
  run_id: string;
  created_at: string;
}

// --- model output types (from the vision and pricing python modules) ---

export interface IntakePrediction extends PredictionMetadata {
  item_id: string;
  image_id: string;
  fine_class: string;
  category_code: CategoryCode;
  category_label: string;
  condition: Condition;
  route_hint: Route;
  confidence: number;
  missing_information: string[];
  model_version: string;
  brand_signal?: string | null;
  detected_text?: string | null;
  labels?: string[] | null;
}

export interface PriceChannelPrediction extends PredictionMetadata {
  item_id: string;
  recommended_route: Route;
  price_low: number;
  price_high: number;
  recommended_price: number;
  expected_sell_through: number;
  expected_margin_dollars: number;
  expected_margin_rate?: number | null;
  channel_cost_estimate: number;
  expected_net_revenue: number;
  confidence: number;
  explanation: string;
  model_version: string;
}

// --- rules layer output types ---

export interface Tag {
  project_prefix: string;
  tag_id: string;
  item_id: string;
  location_id: string;
  category_code: CategoryCode;
  tag_color: TagColor;
  price: number;
  production_date: string;
  markdown_date: string;
  pull_date: string;
  barcode_payload: string;
  route: Route;
  staff_override_allowed: boolean;
}

export interface RulesResult {
  rules_result_id: string;
  item_id: string;
  intake_prediction_id: string;
  price_channel_prediction_id: string;
  rules_version: string;
  created_at: string;
  tag: Tag;
  final_route: Route;
  route_explanation: string;
  warnings: string[];
  staff_override_route?: Route | null;
}

// --- domain objects ---

export interface Gaylord {
  gaylord_id: string;
  rdc_number: string;
  location_id: string;
  category_code: CategoryCode;
  category_label: string;
  date_opened: string;
  fullness_percent: number;
  status: GaylordStatus;
  qr_payload: string;
}

export interface DemoItem {
  image_id: string;
  image_url: string;
  fine_class: string;
  category_code: CategoryCode;
  condition: Condition;
  brand_signal: string;
  staff_note: string;
  source_type?: SourceType;
  capture_session_id?: string | null;
  captured_at?: string | null;
}

export interface CaptureImage {
  image_id: string;
  session_id: string;
  mode: CaptureUploadMode;
  source: CaptureSource;
  image_url: string;
  content_type: string;
  bytes_length: number;
  width?: number | null;
  height?: number | null;
  original_filename?: string | null;
  created_at: string;
}

export interface CaptureSession {
  session_id: string;
  station_id: string;
  created_by?: string | null;
  created_at: string;
  expires_at: string;
  connected_at?: string | null;
  last_seen_at?: string | null;
  device_label?: string | null;
  status: CaptureSessionStatus;
  connect_url?: string | null;
  latest_preview?: CaptureImage | null;
  latest_capture?: CaptureImage | null;
  recent_captures: CaptureImage[];
}

export interface EcommerceHandoff {
  status: EcommerceHandoffStatus;
  draft_title: string;
  draft_category: string;
  condition_note: string;
  labor_shipping_note: string;
  review_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProcessedItem {
  item_id: string;
  image_id?: string;
  intake_prediction_id?: string;
  price_channel_prediction_id?: string;
  rules_result_id?: string;
  demo_item: DemoItem;
  intake: IntakePrediction;
  price_channel: PriceChannelPrediction;
  rules_result: RulesResult;
  intake_snapshot?: IntakePrediction;
  price_channel_snapshot?: PriceChannelPrediction;
  rules_result_snapshot?: RulesResult;
  final_route?: Route;
  staff_override_route?: Route | null;
  staff_override_reason?: StaffOverrideReasonCode | null;
  category_code?: CategoryCode;
  category_label?: string;
  recommended_price?: number;
  tag_id?: string;
  tag_color?: TagColor;
  barcode_payload?: string;
  accepted_by?: string;
  location_id?: string;
  rdc_number?: string;
  station_id?: string;
  timestamp: string;
  created_at?: string;
  updated_at?: string;
  ecommerce_handoff?: EcommerceHandoff | null;
}

export type RouteBreakdown = Partial<Record<Route, number>>;
export type CategoryBreakdown = Partial<Record<CategoryCode, number>>;

export interface DashboardMetrics {
  as_of_timestamp: string;
  open_gaylords: Gaylord[];
  items_processed_today: number;
  ecommerce_candidates_today: number;
  salvage_recycling_candidates_today: number;
  reprocess_required_today: number;
  pickup_priority: PickupPriority;
  staffing_note: string;
  expected_net_revenue_today: number;
  expected_gross_revenue_today: number;
  landfill_diversion_estimate_lbs: number;
  route_breakdown: RouteBreakdown;
  category_breakdown: CategoryBreakdown;
  recent_items: ProcessedItem[];
}
