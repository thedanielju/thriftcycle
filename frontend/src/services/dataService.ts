import {
  MOCK_DEMO_ITEMS,
  MOCK_INTAKE_PREDICTIONS,
  MOCK_PRICE_CHANNEL_PREDICTIONS,
} from "@/data/mockItems";
import { MOCK_DASHBOARD } from "@/data/mockDashboard";
import { MOCK_GAYLORDS } from "@/data/mockGaylords";
import { applyRules } from "@/services/rulesEngine";
import type {
  CaptureImage,
  CaptureSession,
  CaptureSource,
  CaptureUploadMode,
  Condition,
  DashboardMetrics,
  DemoItem,
  EcommerceHandoff,
  EcommerceHandoffReviewStatus,
  Gaylord,
  IntakePrediction,
  ProcessedItem,
  PriceChannelPrediction,
  Route,
  RulesResult,
  StaffOverrideReasonCode,
} from "@/types";

export type IntakePredictionInput = Pick<
  IntakePrediction,
  | "item_id"
  | "fine_class"
  | "category_code"
  | "condition"
  | "route_hint"
> & {
  brand_signal?: string;
};

export type RulesEvaluationInput = {
  intake: IntakePrediction;
  price_channel: PriceChannelPrediction;
  override_route?: Route | null;
  production_date?: string;
  location_id?: string;
};

export type ProcessedItemInput = {
  demo_item: DemoItem;
  intake: IntakePrediction;
  price_channel: PriceChannelPrediction;
  override_route?: Route | null;
  staff_override_reason?: StaffOverrideReasonCode | null;
  accepted_by: string;
  location_id?: string;
  rdc_number?: string;
  station_id: string;
  timestamp?: string;
};

export type ProcessedItemEcommerceHandoffReviewInput = {
  status: EcommerceHandoffReviewStatus;
  review_note?: string | null;
};

export type CreateCaptureSessionInput = {
  station_id: string;
  created_by?: string | null;
};

export type ConnectCaptureSessionInput = {
  session_token: string;
  device_label?: string | null;
};

export type UploadCaptureImageInput = {
  session_token: string;
  mode: CaptureUploadMode;
  source: CaptureSource;
  file: File;
  width?: number | null;
  height?: number | null;
};

export type DataMode = "checking" | "live" | "mock";
export type DataModeReason =
  | "startup"
  | "no_api_base_url"
  | "auth_or_api_key_failure"
  | "backend_unreachable"
  | "invalid_json_response"
  | "route_unavailable"
  | "server_unavailable";

export type DataModeStatus = {
  mode: DataMode;
  reason: DataModeReason;
  message: string;
  configuredApi: boolean;
  fallbackActive: boolean;
  lastPath?: string;
  lastStatus?: number;
};

type ProcessedItemApiPayload = Omit<
  ProcessedItem,
  "intake" | "price_channel" | "rules_result"
> & {
  intake?: IntakePrediction;
  price_channel?: PriceChannelPrediction;
  rules_result?: RulesResult;
  intake_snapshot?: IntakePrediction;
  price_channel_snapshot?: PriceChannelPrediction;
  rules_result_snapshot?: RulesResult;
};

const SIMULATED_LATENCY_MS = 150;
// we keep the demo key blank by default so a public repo never ships a fake
// credential, and the app stays reviewable in mock mode without one.
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "") ?? "";
const API_KEY = import.meta.env.VITE_BACKEND_API_KEY?.trim() ?? "";
const SELLABLE_ROUTES: Route[] = [
  "sales_floor",
  "outlet",
  "ecommerce_candidate",
];
const DEFAULT_FLOW_OVERRIDE_ROUTES = new Set<Route>([
  ...SELLABLE_ROUTES,
  "reprocess",
  "special_handling",
]);
const OVERRIDE_ROUTE_CHANGE_REASONS: Record<
  StaffOverrideReasonCode,
  string
> = {
  missing_tag_or_info:
    "Staff override selected reprocess for missing tag or info.",
  safety_or_damage_check:
    "Staff override selected special handling for safety or damage review.",
  condition_mismatch:
    "Staff override changed the route because condition evidence did not match the recommendation.",
  merchandising_judgment:
    "Staff override changed the sale route based on merchandising judgment.",
  high_value_or_authenticity:
    "Staff override changed the route for high-value or authenticity review.",
  manager_direction:
    "Staff override changed the route based on manager direction.",
};
const ECOMMERCE_LABOR_SHIPPING_NOTE =
  "Online resale adds photography, listing, storage, packing, and shipping work. Review fit before handoff.";
const ACCEPTED_BY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/;
const STATION_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/;

const dataModeListeners = new Set<(status: DataModeStatus) => void>();

let dataModeStatus: DataModeStatus = hasConfiguredApi()
  ? {
      mode: "checking",
      reason: "startup",
      message: "Checking live backend access for the public demo path.",
      configuredApi: true,
      fallbackActive: false,
    }
  : {
      mode: "mock",
      reason: "no_api_base_url",
      message:
        "Mock fallback active: VITE_API_BASE_URL is not configured, so startup is using local demo data.",
      configuredApi: false,
      fallbackActive: true,
    };

class ApiFallbackError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiFallbackError";
    this.status = status;
  }
}

class InvalidApiResponseError extends Error {
  readonly status?: number;
  readonly contentType?: string;

  constructor(message: string, status?: number, contentType?: string) {
    super(message);
    this.name = "InvalidApiResponseError";
    this.status = status;
    this.contentType = contentType;
  }
}

function delay<T>(value: T, ms: number = SIMULATED_LATENCY_MS): Promise<T> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(value), ms);
  });
}

function buildUrl(path: string) {
  return `${API_BASE_URL}${path}`;
}

function resolveGaylordStatus(
  currentStatus: Gaylord["status"],
  fullnessPercent: number,
): Gaylord["status"] {
  if (fullnessPercent >= 100) {
    return "full";
  }

  if (currentStatus === "full") {
    return "open";
  }

  return currentStatus;
}

function hasConfiguredApi() {
  // api_base_url is the switch for attempting live backend calls; a missing
  // api_key is handled in fetchJson so we can emit a specific auth fallback.
  return API_BASE_URL.length > 0;
}

function assertConfiguredApi(path: string) {
  if (!hasConfiguredApi()) {
    throw new Error(
      `Live backend access is required for ${path}. Configure VITE_API_BASE_URL first.`,
    );
  }
}

function emitDataModeStatus(nextStatus: DataModeStatus) {
  dataModeStatus = nextStatus;
  for (const listener of dataModeListeners) {
    listener({ ...nextStatus });
  }
}

function markLiveBackend(path: string) {
  if (!hasConfiguredApi() || dataModeStatus.fallbackActive) {
    return;
  }

  emitDataModeStatus({
    mode: "live",
    reason: "startup",
    message:
      "Live backend connected. Startup data and item accepts are using the protected API.",
    configuredApi: true,
    fallbackActive: false,
    lastPath: path,
  });
}

function buildMockFallbackStatus(path: string, error: unknown): DataModeStatus {
  if (!hasConfiguredApi()) {
    return {
      mode: "mock",
      reason: "no_api_base_url",
      message:
        "Mock fallback active: VITE_API_BASE_URL is not configured, so startup is using local demo data.",
      configuredApi: false,
      fallbackActive: true,
      lastPath: path,
    };
  }

  if (error instanceof ApiFallbackError && [401, 403].includes(error.status ?? 0)) {
    return {
      mode: "mock",
      reason: "auth_or_api_key_failure",
      message:
        "Mock fallback active: backend auth or API key failed. Check Nginx Basic auth and VITE_BACKEND_API_KEY before live review.",
      configuredApi: true,
      fallbackActive: true,
      lastPath: path,
      lastStatus: error.status,
    };
  }

  if (
    error instanceof ApiFallbackError &&
    [404, 501].includes(error.status ?? 0)
  ) {
    return {
      mode: "mock",
      reason: "route_unavailable",
      message:
        "Mock fallback active: the configured backend route is unavailable for this frontend build.",
      configuredApi: true,
      fallbackActive: true,
      lastPath: path,
      lastStatus: error.status,
    };
  }

  if (
    error instanceof ApiFallbackError &&
    [502, 503, 504].includes(error.status ?? 0)
  ) {
    return {
      mode: "mock",
      reason: "server_unavailable",
      message:
        "Mock fallback active: the backend is reachable but currently unavailable.",
      configuredApi: true,
      fallbackActive: true,
      lastPath: path,
      lastStatus: error.status,
    };
  }

  if (error instanceof InvalidApiResponseError) {
    return {
      mode: "mock",
      reason: "invalid_json_response",
      message:
        "Mock fallback active: the backend response was not valid JSON for this route.",
      configuredApi: true,
      fallbackActive: true,
      lastPath: path,
      lastStatus: error.status,
    };
  }

  return {
    mode: "mock",
    reason: "backend_unreachable",
    message:
      "Mock fallback active: the frontend could not reach the backend from this browser session.",
    configuredApi: true,
    fallbackActive: true,
    lastPath: path,
  };
}

export function getDataModeStatus(): DataModeStatus {
  return { ...dataModeStatus };
}

export function subscribeToDataModeStatus(
  listener: (status: DataModeStatus) => void,
) {
  dataModeListeners.add(listener);
  return () => {
    dataModeListeners.delete(listener);
  };
}

export async function createCaptureSession(
  payload: CreateCaptureSessionInput,
): Promise<CaptureSession> {
  assertConfiguredApi("/capture-sessions");
  const session = await fetchJson<CaptureSession>("/capture-sessions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  markLiveBackend("/capture-sessions");
  return normalizeCaptureSession(session);
}

export async function getCaptureSession(
  sessionId: string,
): Promise<CaptureSession> {
  assertConfiguredApi(`/capture-sessions/${sessionId}`);
  const session = await fetchJson<CaptureSession>(`/capture-sessions/${sessionId}`);
  markLiveBackend(`/capture-sessions/${sessionId}`);
  return normalizeCaptureSession(session);
}

export async function connectCaptureSession(
  sessionId: string,
  payload: ConnectCaptureSessionInput,
): Promise<CaptureSession> {
  assertConfiguredApi(`/capture-sessions/${sessionId}/connect`);
  const session = await fetchJson<CaptureSession>(
    `/capture-sessions/${sessionId}/connect`,
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
  );
  markLiveBackend(`/capture-sessions/${sessionId}/connect`);
  return normalizeCaptureSession(session);
}

export async function uploadCaptureImage(
  sessionId: string,
  payload: UploadCaptureImageInput,
): Promise<CaptureImage> {
  assertConfiguredApi(`/capture-sessions/${sessionId}/images`);
  const formData = new FormData();
  formData.set("session_token", payload.session_token);
  formData.set("mode", payload.mode);
  formData.set("source", payload.source);
  if (payload.width != null) {
    formData.set("width", String(payload.width));
  }
  if (payload.height != null) {
    formData.set("height", String(payload.height));
  }
  formData.set("image", payload.file, payload.file.name);

  const image = await fetchJson<CaptureImage>(
    `/capture-sessions/${sessionId}/images`,
    {
      method: "POST",
      body: formData,
    },
  );
  markLiveBackend(`/capture-sessions/${sessionId}/images`);
  return normalizeCaptureImage(image);
}

function normalizeProcessedItem(payload: ProcessedItemApiPayload): ProcessedItem {
  const intake = payload.intake ?? payload.intake_snapshot!;
  const priceChannel = payload.price_channel ?? payload.price_channel_snapshot!;
  const rulesResult = payload.rules_result ?? payload.rules_result_snapshot!;

  return {
    ...payload,
    intake,
    price_channel: priceChannel,
    rules_result: rulesResult,
    intake_snapshot: payload.intake_snapshot ?? intake,
    price_channel_snapshot: payload.price_channel_snapshot ?? priceChannel,
    rules_result_snapshot: payload.rules_result_snapshot ?? rulesResult,
    final_route: payload.final_route ?? rulesResult.final_route,
    category_code: payload.category_code ?? intake.category_code,
    category_label: payload.category_label ?? intake.category_label,
    recommended_price:
      payload.recommended_price ?? priceChannel.recommended_price,
    tag_id: payload.tag_id ?? rulesResult.tag.tag_id,
    tag_color: payload.tag_color ?? rulesResult.tag.tag_color,
    barcode_payload: payload.barcode_payload ?? rulesResult.tag.barcode_payload,
  };
}

function resolveApiAssetUrl(path: string) {
  if (!path) {
    return path;
  }

  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  if (!path.startsWith("/")) {
    return buildUrl(`/${path}`);
  }

  return buildUrl(path);
}

function normalizeCaptureImage(payload: CaptureImage): CaptureImage {
  return {
    ...payload,
    image_url: resolveApiAssetUrl(payload.image_url),
  };
}

function normalizeCaptureSession(payload: CaptureSession): CaptureSession {
  let connectUrl = payload.connect_url ?? null;
  if (connectUrl && typeof window !== "undefined") {
    try {
      const parsed = new URL(connectUrl, window.location.origin);
      connectUrl = `${window.location.origin}${parsed.pathname}${parsed.search}`;
    } catch {
      connectUrl = payload.connect_url ?? null;
    }
  }

  return {
    ...payload,
    connect_url: connectUrl,
    latest_preview: payload.latest_preview
      ? normalizeCaptureImage(payload.latest_preview)
      : null,
    latest_capture: payload.latest_capture
      ? normalizeCaptureImage(payload.latest_capture)
      : null,
    recent_captures: (payload.recent_captures ?? []).map(normalizeCaptureImage),
  };
}

function normalizeWhitespace(value: string | null | undefined) {
  return (value ?? "").trim().replace(/\s+/g, " ");
}

function validateOperatorAlias(value: string | null | undefined) {
  const alias = normalizeWhitespace(value);

  if (!alias) {
    throw new Error("accepted_by is required.");
  }

  if (!ACCEPTED_BY_PATTERN.test(alias)) {
    throw new Error(
      "accepted_by must be 2-32 characters using letters, numbers, hyphens, or underscores.",
    );
  }

  return alias;
}

function validateStationId(value: string | null | undefined) {
  const stationId = normalizeWhitespace(value);

  if (!stationId) {
    throw new Error("station_id is required.");
  }

  if (!STATION_ID_PATTERN.test(stationId)) {
    throw new Error(
      "station_id must be 2-32 characters using letters, numbers, hyphens, or underscores.",
    );
  }

  return stationId;
}

function canChangeSaleRoute(
  rulesResult: RulesResult,
  intake: IntakePrediction,
) {
  return (
    SELLABLE_ROUTES.includes(rulesResult.final_route) &&
    rulesResult.warnings.length === 0 &&
    intake.condition !== "unsafe_unknown"
  );
}

function annotateStaffOverrideAllowed(
  rulesResult: RulesResult,
  intake: IntakePrediction,
): RulesResult {
  return {
    ...rulesResult,
    tag: {
      ...rulesResult.tag,
      staff_override_allowed: canChangeSaleRoute(rulesResult, intake),
    },
  };
}

function validateOverrideRoute(options: {
  rulesResult: RulesResult;
  intake: IntakePrediction;
  overrideRoute: Route;
}) {
  const { rulesResult, intake, overrideRoute } = options;

  if (!DEFAULT_FLOW_OVERRIDE_ROUTES.has(overrideRoute)) {
    throw new Error(
      `override_route '${overrideRoute}' is not allowed in the default operator flow.`,
    );
  }

  if (rulesResult.final_route === "special_handling") {
    throw new Error(
      "Items already in special_handling cannot be rerouted in the default operator flow.",
    );
  }

  if (intake.condition === "unsafe_unknown" || rulesResult.warnings.length > 0) {
    if (overrideRoute !== "special_handling") {
      throw new Error(
        "Items with safety warnings can only be escalated to special_handling.",
      );
    }
    return;
  }

  if (rulesResult.final_route === "reprocess") {
    if (overrideRoute !== "special_handling") {
      throw new Error(
        "Items in reprocess can only be escalated to special_handling in the default operator flow.",
      );
    }
    return;
  }

  if (
    overrideRoute === "ecommerce_candidate" &&
    rulesResult.final_route !== "ecommerce_candidate"
  ) {
    throw new Error(
      "Manual promotion into ecommerce_candidate is not allowed in the default operator flow.",
    );
  }

  if (SELLABLE_ROUTES.includes(overrideRoute) || overrideRoute === "reprocess") {
    if (!canChangeSaleRoute(rulesResult, intake)) {
      throw new Error(
        overrideRoute === "reprocess"
          ? "reprocess is only allowed from a warning-free sellable rules result in the default operator flow."
          : "Sale-route changes are only allowed when the rules result is already sellable and warning-free.",
      );
    }
  }
}

function resolveOverride(options: {
  rulesResult: RulesResult;
  intake: IntakePrediction;
  overrideRoute?: Route | null;
  overrideReason?: StaffOverrideReasonCode | null;
  requireReason: boolean;
}) {
  const {
    rulesResult,
    intake,
    overrideRoute,
    overrideReason,
    requireReason,
  } = options;

  if (!overrideRoute || overrideRoute === rulesResult.final_route) {
    if (overrideReason) {
      throw new Error(
        "staff_override_reason is only allowed when override_route changes the accepted route.",
      );
    }

    return {
      overrideRoute: null,
      overrideReason: null,
    };
  }

  validateOverrideRoute({
    rulesResult,
    intake,
    overrideRoute,
  });

  if (requireReason && !overrideReason) {
    throw new Error(
      "staff_override_reason is required when override_route changes the accepted route.",
    );
  }

  return {
    overrideRoute,
    overrideReason: overrideReason ?? null,
  };
}

function applyRouteOverride(
  rulesResult: RulesResult,
  overrideRoute?: Route | null,
  overrideReason?: StaffOverrideReasonCode | null,
): RulesResult {
  if (!overrideRoute) {
    return rulesResult;
  }

  const barcodeParts = rulesResult.tag.barcode_payload.split("|");
  barcodeParts[barcodeParts.length - 1] = overrideRoute.toUpperCase();

  return {
    ...rulesResult,
    final_route: overrideRoute,
    staff_override_route: overrideRoute,
    route_explanation: [
      OVERRIDE_ROUTE_CHANGE_REASONS[overrideReason ?? "manager_direction"],
      rulesResult.route_explanation,
    ].join(" "),
    tag: {
      ...rulesResult.tag,
      route: overrideRoute,
      barcode_payload: barcodeParts.join("|"),
    },
  };
}

function buildMockRulesResult(options: {
  intake: IntakePrediction;
  priceChannel: PriceChannelPrediction;
  timestamp?: string;
  locationId?: string;
}) {
  const productionDate = options.timestamp
    ? new Date(options.timestamp)
    : undefined;

  return annotateStaffOverrideAllowed(
    applyRules(options.intake, options.priceChannel, {
      productionDate,
      locationId: options.locationId,
    }),
    options.intake,
  );
}

function buildConditionNote(intake: IntakePrediction) {
  const prefix = `Appears ${intake.condition.replaceAll("_", " ")} from intake image. Human review required before any online listing.`;

  if (intake.missing_information.length === 0) {
    return prefix;
  }

  return `${prefix} Missing information: ${intake.missing_information.join(", ")}.`;
}

function buildEcommerceHandoff(
  intake: IntakePrediction,
  timestamp: string,
): EcommerceHandoff {
  const draftTitle = normalizeWhitespace(
    [intake.brand_signal, intake.fine_class].filter(Boolean).join(" ") ||
      intake.fine_class,
  );

  return {
    status: "pending_review",
    draft_title: draftTitle,
    draft_category: intake.category_label,
    condition_note: buildConditionNote(intake),
    labor_shipping_note: ECOMMERCE_LABOR_SHIPPING_NOTE,
    review_note: null,
    reviewed_at: null,
    created_at: timestamp,
    updated_at: timestamp,
  };
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
  // we never fall back to a hardcoded key; a blank key fails closed into mock
  // mode until a reviewer supplies their own local .env values.
  if (!API_KEY) {
    throw new ApiFallbackError(
      "VITE_BACKEND_API_KEY is required for live backend requests.",
      401,
    );
  }
  const body = init?.body;
  const headers = new Headers(init?.headers);
  if (!(body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("X-API-Key", API_KEY);
  const response = await fetch(buildUrl(path), {
    ...init,
    headers,
  });

  if (!response.ok) {
    throw new ApiFallbackError(
      `API request failed: ${response.status} ${response.statusText}`,
      response.status,
    );
  }

  const contentType = response.headers.get("Content-Type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    throw new InvalidApiResponseError(
      `API response was not JSON for ${path}`,
      response.status,
      contentType,
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new InvalidApiResponseError(
      `API response could not be parsed as JSON for ${path}`,
      response.status,
      contentType,
    );
  }
}

function shouldFallbackToMocks(error: unknown) {
  if (!hasConfiguredApi()) {
    return true;
  }

  if (error instanceof TypeError || error instanceof InvalidApiResponseError) {
    return true;
  }

  return (
    error instanceof ApiFallbackError &&
    [401, 403, 404, 501, 502, 503, 504].includes(error.status ?? 0)
  );
}

// we try the live backend first and fall back to mock data on any recoverable
// failure so the demo never blanks when the api is unconfigured or unreachable.
async function withMockFallback<T>(options: {
  path: string;
  apiCall: () => Promise<T>;
  mockValue: () => T;
}): Promise<T> {
  if (!hasConfiguredApi()) {
    emitDataModeStatus(
      buildMockFallbackStatus(options.path, new Error("API base not configured")),
    );
    return delay(options.mockValue());
  }

  try {
    const value = await options.apiCall();
    markLiveBackend(options.path);
    return value;
  } catch (error) {
    if (shouldFallbackToMocks(error)) {
      emitDataModeStatus(buildMockFallbackStatus(options.path, error));
      return delay(options.mockValue());
    }

    throw error;
  }
}

export async function classifyItem(
  imageId: string,
  options?: {
    conditionOverride?: Condition | null;
  },
): Promise<IntakePrediction> {
  return withMockFallback({
    path: "/intake/classify",
    apiCall: () =>
      fetchJson<IntakePrediction>("/intake/classify", {
        method: "POST",
        body: JSON.stringify({
          image_id: imageId,
          condition_override: options?.conditionOverride ?? null,
        }),
      }),
    mockValue: () => {
      const match = MOCK_INTAKE_PREDICTIONS.find((p) => p.image_id === imageId);
      if (!match) {
        throw new Error(`No mock intake prediction for image_id=${imageId}`);
      }

      return {
        ...match,
        condition: options?.conditionOverride ?? match.condition,
      };
    },
  });
}

export async function predictPriceChannel(
  item: IntakePredictionInput,
): Promise<PriceChannelPrediction> {
  return withMockFallback({
    path: "/price-channel/predict",
    apiCall: () =>
      fetchJson<PriceChannelPrediction>("/price-channel/predict", {
        method: "POST",
        body: JSON.stringify(item),
      }),
    mockValue: () => {
      const match = MOCK_PRICE_CHANNEL_PREDICTIONS.find(
        (prediction) => prediction.item_id === item.item_id,
      );
      if (!match) {
        throw new Error(
          `No mock price/channel prediction for item_id=${item.item_id}`,
        );
      }

      return match;
    },
  });
}

export async function evaluateRules(
  payload: RulesEvaluationInput,
): Promise<RulesResult> {
  return withMockFallback({
    path: "/rules/evaluate",
    apiCall: () =>
      fetchJson<RulesResult>("/rules/evaluate", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    mockValue: () => {
      const baseRulesResult = buildMockRulesResult({
        intake: payload.intake,
        priceChannel: payload.price_channel,
        timestamp: payload.production_date,
        locationId: payload.location_id,
      });
      const { overrideRoute } = resolveOverride({
        rulesResult: baseRulesResult,
        intake: payload.intake,
        overrideRoute: payload.override_route,
        overrideReason: null,
        requireReason: false,
      });

      return applyRouteOverride(baseRulesResult, overrideRoute, null);
    },
  });
}

export async function acceptProcessedItem(
  payload: ProcessedItemInput,
): Promise<ProcessedItem> {
  return withMockFallback({
    path: "/processed-items",
    apiCall: async () =>
      normalizeProcessedItem(
        await fetchJson<ProcessedItemApiPayload>("/processed-items", {
          method: "POST",
          body: JSON.stringify(payload),
        }),
      ),
    mockValue: () => {
      const timestamp = payload.timestamp ?? new Date().toISOString();
      const acceptedBy = validateOperatorAlias(payload.accepted_by);
      const stationId = validateStationId(payload.station_id);
      const baseRulesResult = buildMockRulesResult({
        intake: payload.intake,
        priceChannel: payload.price_channel,
        timestamp,
        locationId: payload.location_id,
      });
      const { overrideRoute, overrideReason } = resolveOverride({
        rulesResult: baseRulesResult,
        intake: payload.intake,
        overrideRoute: payload.override_route,
        overrideReason: payload.staff_override_reason,
        requireReason: true,
      });
      const rulesResult = applyRouteOverride(
        baseRulesResult,
        overrideRoute,
        overrideReason,
      );
      const ecommerceHandoff =
        rulesResult.final_route === "ecommerce_candidate"
          ? buildEcommerceHandoff(payload.intake, timestamp)
          : null;

      return normalizeProcessedItem({
        item_id: payload.intake.item_id,
        image_id: payload.intake.image_id,
        intake_prediction_id: payload.intake.prediction_id,
        price_channel_prediction_id: payload.price_channel.prediction_id,
        rules_result_id: rulesResult.rules_result_id,
        demo_item: payload.demo_item,
        intake_snapshot: payload.intake,
        price_channel_snapshot: payload.price_channel,
        rules_result_snapshot: rulesResult,
        final_route: rulesResult.final_route,
        staff_override_route: overrideRoute,
        staff_override_reason: overrideReason,
        category_code: payload.intake.category_code,
        category_label: payload.intake.category_label,
        recommended_price: payload.price_channel.recommended_price,
        tag_id: rulesResult.tag.tag_id,
        tag_color: rulesResult.tag.tag_color,
        barcode_payload: rulesResult.tag.barcode_payload,
        accepted_by: acceptedBy,
        location_id: payload.location_id ?? "GGW-DC-01",
        rdc_number: payload.rdc_number ?? "014",
        station_id: stationId,
        timestamp,
        created_at: timestamp,
        updated_at: timestamp,
        ecommerce_handoff: ecommerceHandoff,
      });
    },
  });
}

export async function updateProcessedItemEcommerceHandoff(
  item: ProcessedItem,
  payload: ProcessedItemEcommerceHandoffReviewInput,
): Promise<ProcessedItem> {
  return withMockFallback({
    path: `/processed-items/${item.item_id}/ecommerce-handoff`,
    apiCall: async () =>
      normalizeProcessedItem(
        await fetchJson<ProcessedItemApiPayload>(
          `/processed-items/${item.item_id}/ecommerce-handoff`,
          {
            method: "PATCH",
            body: JSON.stringify(payload),
          },
        ),
      ),
    mockValue: () => {
      if (!item.ecommerce_handoff) {
        throw new Error("This item does not have an e-commerce handoff.");
      }

      const timestamp = new Date().toISOString();

      return {
        ...item,
        updated_at: timestamp,
        ecommerce_handoff: {
          ...item.ecommerce_handoff,
          status: payload.status,
          review_note: payload.review_note ?? null,
          reviewed_at: timestamp,
          updated_at: timestamp,
        },
      };
    },
  });
}

export async function getGaylords(): Promise<Gaylord[]> {
  return withMockFallback({
    path: "/gaylords",
    apiCall: () => fetchJson<Gaylord[]>("/gaylords"),
    mockValue: () => MOCK_GAYLORDS,
  });
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  return withMockFallback({
    path: "/dashboard-metrics",
    apiCall: async () => {
      const payload = await fetchJson<
        DashboardMetrics & {
          recent_items?: ProcessedItemApiPayload[];
        }
      >("/dashboard-metrics");

      // the live payload nests raw recent_items, so we normalize just that slice
      // to the same shape the rest of the app and the mock data already use.
      return {
        ...payload,
        recent_items: (payload.recent_items ?? []).map(normalizeProcessedItem),
      };
    },
    mockValue: () => MOCK_DASHBOARD,
  });
}

export async function getDemoItems(): Promise<DemoItem[]> {
  return withMockFallback({
    path: "/demo-items",
    apiCall: () => fetchJson<DemoItem[]>("/demo-items"),
    mockValue: () => MOCK_DEMO_ITEMS,
  });
}

export async function createGaylord(gaylord: Gaylord): Promise<Gaylord> {
  return withMockFallback({
    path: "/gaylords",
    apiCall: () =>
      fetchJson<Gaylord>("/gaylords", {
        method: "POST",
        body: JSON.stringify({
          gaylord_id: gaylord.gaylord_id,
          rdc_number: gaylord.rdc_number,
          location_id: gaylord.location_id,
          category_code: gaylord.category_code,
          date_opened: gaylord.date_opened,
          fullness_percent: gaylord.fullness_percent,
        }),
      }),
    mockValue: () => gaylord,
  });
}

export async function updateGaylordFullness(
  gaylordId: string,
  fullnessPercent: number,
): Promise<Gaylord> {
  return withMockFallback({
    path: `/gaylords/${gaylordId}`,
    apiCall: () =>
      fetchJson<Gaylord>(`/gaylords/${gaylordId}`, {
        method: "PATCH",
        body: JSON.stringify({ fullness_percent: fullnessPercent }),
      }),
    mockValue: () => {
      const current = MOCK_GAYLORDS.find(
        (gaylord) => gaylord.gaylord_id === gaylordId,
      );
      if (!current) {
        throw new Error(`No mock gaylord for gaylord_id=${gaylordId}`);
      }

      return {
        ...current,
        fullness_percent: fullnessPercent,
        status: resolveGaylordStatus(current.status, fullnessPercent),
      };
    },
  });
}
