import { useEffect, useMemo, useRef, useState } from "react";

import { ActionButtons } from "@/components/ActionButtons";
import { GaylordStrip } from "@/components/GaylordStrip";
import { ItemClassification } from "@/components/ItemClassification";
import { ItemDisplay } from "@/components/ItemDisplay";
import { RemoteCapturePanel } from "@/components/RemoteCapturePanel";
import { RouteRecommendation } from "@/components/RouteRecommendation";
import { TagPreview } from "@/components/TagPreview";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  acceptProcessedItem,
  classifyItem,
  createCaptureSession,
  evaluateRules,
  getDataModeStatus,
  getCaptureSession,
  getDemoItems,
  getGaylords,
  predictPriceChannel,
  subscribeToDataModeStatus,
} from "@/services/dataService";
import {
  type CaptureImage,
  type CaptureSession,
  type Condition,
  type DemoItem,
  type Gaylord,
  type IntakePrediction,
  type PriceChannelPrediction,
  type ProcessedItem,
  type Route,
  type RulesResult,
  type StaffOverrideReasonCode,
} from "@/types";

type ProductionStationProps = {
  processedItems?: ProcessedItem[];
  gaylords?: Gaylord[];
  onProcessItem?: (processedItem: ProcessedItem) => void;
  className?: string;
};

type PredictionState = {
  intake: IntakePrediction;
  priceChannel: PriceChannelPrediction;
  rulesResult: RulesResult;
};

const STATION_ID = "production-station-01";
const STATION_LABEL = "Production Lane 01";
const RDC_NUMBER = "014";
const LOCATION_ID = "GGW-DC-01";
const OPERATOR_STORAGE_KEY = `thriftcycle:${STATION_ID}:operator-alias`;
const OPERATOR_ALIAS_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{1,31}$/;

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});
const LIVE_CAPTURE_DEFAULT_CONDITION: Condition = "good";
const LIVE_CAPTURE_CONDITION_OPTIONS: Array<{
  value: Condition;
  label: string;
}> = [
  { value: "excellent", label: "Excellent" },
  { value: "good", label: "Good" },
  { value: "fair", label: "Fair" },
  { value: "damaged", label: "Damaged" },
  { value: "unsafe_unknown", label: "Unsafe / Unknown" },
];

function bumpGaylordForItem(gaylords: Gaylord[], item: ProcessedItem) {
  const targetIndex = gaylords.reduce(
    (bestIndex, gaylord, index, collection) => {
      if (
        gaylord.status !== "open" ||
        gaylord.category_code !== item.intake.category_code
      ) {
        return bestIndex;
      }

      if (bestIndex === -1) {
        return index;
      }

      return gaylord.fullness_percent >
        collection[bestIndex].fullness_percent
        ? index
        : bestIndex;
    },
    -1,
  );

  if (targetIndex === -1) {
    return gaylords;
  }

  return gaylords.map((gaylord, index) => {
    if (index !== targetIndex) {
      return gaylord;
    }

    const fullness = Math.min(100, gaylord.fullness_percent + 3);
    return {
      ...gaylord,
      fullness_percent: fullness,
      status: fullness >= 100 ? ("full" as const) : gaylord.status,
    };
  });
}

function findNextUnprocessedIndex({
  items,
  currentIndex,
  processedImageIds,
}: {
  items: DemoItem[];
  currentIndex: number;
  processedImageIds: Set<string>;
}) {
  for (let offset = 1; offset <= items.length; offset += 1) {
    const nextIndex = (currentIndex + offset) % items.length;
    if (!processedImageIds.has(items[nextIndex].image_id)) {
      return nextIndex;
    }
  }

  return currentIndex;
}

function getDemoDisplayName(item: DemoItem) {
  if ((item.source_type ?? "demo") === "capture") {
    return "Remote iPhone Capture";
  }

  const words = item.fine_class
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));
  if (item.brand_signal.trim()) {
    return `${item.brand_signal} ${words.join(" ")}`;
  }
  return words.join(" ");
}

function normalizeWhitespace(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function isValidOperatorAlias(value: string) {
  return OPERATOR_ALIAS_PATTERN.test(value);
}

function loadStoredOperatorAlias() {
  if (typeof window === "undefined") {
    return null;
  }

  const stored = normalizeWhitespace(window.localStorage.getItem(OPERATOR_STORAGE_KEY) ?? "");
  return stored && isValidOperatorAlias(stored) ? stored : null;
}

function buildConditionNote(intake: IntakePrediction) {
  const note = `Appears ${intake.condition.replaceAll("_", " ")} from intake image. Human review required before any online listing.`;

  if (intake.missing_information.length === 0) {
    return note;
  }

  return `${note} Missing information: ${intake.missing_information.join(", ")}.`;
}

function buildCaptureDemoItem(capture: CaptureImage): DemoItem {
  return {
    image_id: capture.image_id,
    image_url: capture.image_url,
    fine_class: "remote capture",
    category_code: "M",
    condition: LIVE_CAPTURE_DEFAULT_CONDITION,
    brand_signal: "",
    staff_note: `Captured from the iPhone companion at ${new Date(
      capture.created_at,
    ).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    })}.`,
    source_type: "capture",
    capture_session_id: capture.session_id,
    captured_at: capture.created_at,
  };
}

function dedupeItems(items: DemoItem[]) {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.image_id)) {
      return false;
    }
    seen.add(item.image_id);
    return true;
  });
}

export default function ProductionStation({
  processedItems: processedItemsProp,
  gaylords: gaylordsProp,
  onProcessItem,
  className = "",
}: ProductionStationProps) {
  const [demoItems, setDemoItems] = useState<DemoItem[]>([]);
  const [captureItems, setCaptureItems] = useState<DemoItem[]>([]);
  const [localGaylords, setLocalGaylords] = useState<Gaylord[]>([]);
  const [localProcessedItems, setLocalProcessedItems] = useState<
    ProcessedItem[]
  >([]);
  const [currentItemId, setCurrentItemId] = useState<string | null>(null);
  const [prediction, setPrediction] = useState<PredictionState | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [isAccepting, setIsAccepting] = useState(false);
  const [operatorAliasInput, setOperatorAliasInput] = useState(
    () => loadStoredOperatorAlias() ?? "",
  );
  const [operatorAlias, setOperatorAlias] = useState<string | null>(() =>
    loadStoredOperatorAlias(),
  );
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [dataModeStatus, setDataModeStatus] = useState(() =>
    getDataModeStatus(),
  );
  const [captureSession, setCaptureSession] = useState<CaptureSession | null>(
    null,
  );
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [captureConditionOverrides, setCaptureConditionOverrides] = useState<
    Record<string, Condition>
  >({});
  const resetTimerRef = useRef<number | null>(null);
  const latestRemoteCaptureIdRef = useRef<string | null>(null);

  const processedItems = processedItemsProp ?? localProcessedItems;
  const gaylords = gaylordsProp ?? localGaylords;
  // phone stills land in captureItems out of band, so we merge them ahead of the
  // desktop demo queue and dedupe to keep a single ordered item list.
  const allItems = useMemo(
    () => dedupeItems([...captureItems, ...demoItems]),
    [captureItems, demoItems],
  );
  const resolvedCurrentItemId =
    currentItemId && allItems.some((item) => item.image_id === currentItemId)
      ? currentItemId
      : allItems[0]?.image_id ?? null;
  const currentItem =
    allItems.find((item) => item.image_id === resolvedCurrentItemId) ??
    allItems[0];
  const currentItemImageId = currentItem?.image_id ?? null;
  const currentItemBrandSignal = currentItem?.brand_signal ?? "";
  const currentItemIndex = currentItem
    ? allItems.findIndex((item) => item.image_id === currentItem.image_id)
    : -1;
  const currentCaptureCondition =
    currentItem && (currentItem.source_type ?? "demo") === "capture"
      ? captureConditionOverrides[currentItem.image_id] ??
        LIVE_CAPTURE_DEFAULT_CONDITION
      : null;
  const currentItemDisplayName = useMemo(() => {
    if (!currentItem) {
      return "";
    }

    if (prediction?.intake.image_id === currentItem.image_id) {
      return getDemoDisplayName({
        ...currentItem,
        fine_class: prediction.intake.fine_class,
        brand_signal: prediction.intake.brand_signal ?? currentItem.brand_signal,
      });
    }

    return getDemoDisplayName(currentItem);
  }, [currentItem, prediction]);
  const predictionMatchesCurrent =
    !!currentItem && prediction?.intake.image_id === currentItem.image_id;
  const processedImageIds = useMemo(
    () => new Set(processedItems.map((item) => item.demo_item.image_id)),
    [processedItems],
  );
  const displayRulesResult = prediction?.rulesResult ?? null;
  const hasStableCurrentPrediction =
    !!currentItem && !!prediction && !!displayRulesResult && predictionMatchesCurrent;
  const remoteUnavailableReason = !dataModeStatus.configuredApi
    ? "Remote iPhone capture needs a live backend build with VITE_API_BASE_URL configured."
    : null;
  const ecommercePreview = useMemo(() => {
    if (!prediction || !displayRulesResult) {
      return null;
    }

    if (displayRulesResult.final_route !== "ecommerce_candidate") {
      return null;
    }

    const draftTitle = normalizeWhitespace(
      [prediction.intake.brand_signal, prediction.intake.fine_class]
        .filter(Boolean)
        .join(" ") || prediction.intake.fine_class,
    );

    return {
      draftTitle,
      draftCategory: prediction.intake.category_label,
      conditionNote: buildConditionNote(prediction.intake),
      routeReason: displayRulesResult.route_explanation,
      recommendedPrice: prediction.priceChannel.recommended_price,
      expectedNetRevenue: prediction.priceChannel.expected_net_revenue,
      laborShippingNote:
        "Online resale adds photography, listing, storage, packing, and shipping work. Review fit before handoff.",
    };
  }, [displayRulesResult, prediction]);

  useEffect(() => subscribeToDataModeStatus(setDataModeStatus), []);

  useEffect(() => {
    let mounted = true;

    Promise.all([getDemoItems(), getGaylords()])
      .then(([items, loadedGaylords]) => {
        if (!mounted) return;
        setDemoItems(items);
        if (!gaylordsProp) {
          setLocalGaylords(loadedGaylords);
        }
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Production station data could not be loaded.",
        );
      });

    return () => {
      mounted = false;
    };
  }, [gaylordsProp]);

  useEffect(() => {
    if (!operatorAlias || captureSession || !dataModeStatus.configuredApi) {
      return;
    }

    let mounted = true;

    // we open one capture session per operator so the phone has a known channel
    // to upload stills into before any photos arrive.
    createCaptureSession({
      station_id: STATION_ID,
      created_by: operatorAlias,
    })
      .then((session) => {
        if (!mounted) return;
        setCaptureSession(session);
        setCaptureItems(session.recent_captures.map(buildCaptureDemoItem));
        latestRemoteCaptureIdRef.current = session.latest_capture?.image_id ?? null;
        setCaptureError(null);
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        setCaptureError(
          error instanceof Error
            ? error.message
            : "Remote iPhone capture could not start.",
        );
      });

    return () => {
      mounted = false;
    };
  }, [captureSession, dataModeStatus.configuredApi, operatorAlias]);

  useEffect(() => {
    const captureSessionId = captureSession?.session_id;
    if (!captureSessionId) {
      return;
    }
    const activeCaptureSessionId = captureSessionId;

    let cancelled = false;

    async function refreshCaptureSession() {
      try {
        const nextSession = await getCaptureSession(activeCaptureSessionId);
        if (cancelled) return;

        setCaptureSession(nextSession);
        setCaptureItems(nextSession.recent_captures.map(buildCaptureDemoItem));
        setCaptureError(null);

        const latestCaptureId = nextSession.latest_capture?.image_id ?? null;
        if (
          latestCaptureId &&
          latestCaptureId !== latestRemoteCaptureIdRef.current
        ) {
          latestRemoteCaptureIdRef.current = latestCaptureId;
          setAccepted(false);
          setLoadError(null);
          setCurrentItemId(latestCaptureId);
        }
      } catch (error: unknown) {
        if (cancelled) return;
        setCaptureError(
          error instanceof Error
            ? error.message
            : "Remote iPhone capture could not refresh.",
        );
      }
    }

    // we poll the capture session because the phone uploads stills out of band
    // and the desktop has no other signal that a new photo arrived.
    void refreshCaptureSession();
    const intervalId = window.setInterval(() => {
      void refreshCaptureSession();
    }, 1500);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [captureSession?.session_id]);

  useEffect(() => {
    if (!currentItemImageId) return;

    const activeItemImageId = currentItemImageId;
    const activeItemBrandSignal = currentItemBrandSignal;

    let mounted = true;
    setLoadError(null);

    classifyItem(activeItemImageId, {
      conditionOverride: currentCaptureCondition,
    })
      .then(async (intake) => {
        const priceChannel = await predictPriceChannel({
          item_id: intake.item_id,
          fine_class: intake.fine_class,
          category_code: intake.category_code,
          condition: intake.condition,
          route_hint: intake.route_hint,
          brand_signal: intake.brand_signal ?? activeItemBrandSignal,
        });
        const rulesResult = await evaluateRules({
          intake,
          price_channel: priceChannel,
        });
        if (mounted) {
          setPrediction({ intake, priceChannel, rulesResult });
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (!mounted) return;
        setLoadError(
          error instanceof Error &&
            error.message.startsWith("API request failed: 429")
            ? "Live backend classification is briefly rate-limited. Keeping the last good result on screen."
            : error instanceof Error
              ? error.message
              : "The item could not be classified.",
        );
      });

    return () => {
      mounted = false;
    };
  }, [currentCaptureCondition, currentItemBrandSignal, currentItemImageId]);

  useEffect(
    () => () => {
      if (resetTimerRef.current) {
        window.clearTimeout(resetTimerRef.current);
      }
    },
    [],
  );

  function beginStationSession() {
    const normalizedAlias = normalizeWhitespace(operatorAliasInput);

    if (!normalizedAlias) {
      setSessionError("Enter a short operator alias to start the station session.");
      return;
    }

    if (!isValidOperatorAlias(normalizedAlias)) {
      setSessionError(
        "Operator alias must be 2-32 characters using letters, numbers, hyphens, or underscores.",
      );
      return;
    }

    window.localStorage.setItem(OPERATOR_STORAGE_KEY, normalizedAlias);
    setOperatorAlias(normalizedAlias);
    setOperatorAliasInput(normalizedAlias);
    setSessionError(null);
  }

  function clearStationSession() {
    window.localStorage.removeItem(OPERATOR_STORAGE_KEY);
    setOperatorAlias(null);
    setOperatorAliasInput("");
    setSessionError(null);
    setCaptureSession(null);
    setCaptureItems([]);
    setCaptureError(null);
    latestRemoteCaptureIdRef.current = null;
  }

  function selectItem(index: number) {
    if (resetTimerRef.current) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }
    setAccepted(false);
    setLoadError(null);
    setCurrentItemId(allItems[index]?.image_id ?? null);
  }

  async function acceptCurrentItem(action?: {
    overrideRoute?: Route;
    reason?: StaffOverrideReasonCode;
  }) {
    if (
      !currentItem ||
      !prediction ||
      !displayRulesResult ||
      !operatorAlias ||
      accepted ||
      isAccepting
    ) {
      return;
    }
    if (
      processedItems.some((item) => item.item_id === prediction.intake.item_id)
    ) {
      return;
    }

    setIsAccepting(true);

    try {
      const processedItem = await acceptProcessedItem({
        demo_item: currentItem,
        intake: prediction.intake,
        price_channel: prediction.priceChannel,
        override_route: action?.overrideRoute,
        staff_override_reason: action?.reason ?? null,
        accepted_by: operatorAlias,
        location_id: LOCATION_ID,
        rdc_number: RDC_NUMBER,
        station_id: STATION_ID,
      });

      if (onProcessItem) {
        onProcessItem(processedItem);
      } else {
        setLocalProcessedItems((items) => [processedItem, ...items]);
        setLocalGaylords((items) => bumpGaylordForItem(items, processedItem));
      }

      setAccepted(true);
      const nextProcessedImageIds = new Set(processedImageIds);
      nextProcessedImageIds.add(currentItem.image_id);

      resetTimerRef.current = window.setTimeout(() => {
        setAccepted(false);
        const nextIndex = findNextUnprocessedIndex({
          items: allItems,
          currentIndex: Math.max(currentItemIndex, 0),
          processedImageIds: nextProcessedImageIds,
        });
        setCurrentItemId(allItems[nextIndex]?.image_id ?? null);
      }, 800);
    } catch (error: unknown) {
      setLoadError(
        error instanceof Error
          ? error.message
          : "The item could not be accepted.",
      );
    } finally {
      setIsAccepting(false);
    }
  }

  if (!operatorAlias) {
    return (
      <main className={`min-h-screen bg-transparent p-6 ${className}`}>
        <div className="mx-auto max-w-3xl space-y-4">
          <Card className="overflow-hidden rounded-[1.9rem] border-sky-100/90 bg-white/94">
            <CardHeader>
              <CardTitle>Start Station Session</CardTitle>
              <CardDescription>
                Confirm the operator alias once, then keep the intake flow fast
                and attributable for the rest of the session.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-[1.3rem] border border-slate-200 bg-slate-50/85 p-4">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Fixed station
                  </div>
                  <div className="mt-1 text-lg font-semibold text-slate-950">
                    {STATION_LABEL}
                  </div>
                  <div className="text-sm text-slate-600">{STATION_ID}</div>
                </div>
                <div className="rounded-[1.3rem] border border-slate-200 bg-slate-50/85 p-4">
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    Backend mode
                  </div>
                  <div className="mt-1 text-lg font-semibold text-slate-950">
                    {dataModeStatus.mode === "live"
                      ? "Live backend"
                      : dataModeStatus.mode === "checking"
                        ? "Checking backend"
                        : "Mock fallback"}
                  </div>
                  <div className="text-sm text-slate-600">
                    {dataModeStatus.message}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="operator-alias"
                  className="text-sm font-medium text-slate-800"
                >
                  Operator alias
                </label>
                <input
                  id="operator-alias"
                  type="text"
                  value={operatorAliasInput}
                  onChange={(event) => {
                    setOperatorAliasInput(event.target.value);
                    if (sessionError) {
                      setSessionError(null);
                    }
                  }}
                  placeholder="ex. AB12"
                  maxLength={32}
                  className="flex h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100"
                />
                <p className="text-xs text-slate-500">
                  Enter initials or a badge-style alias once. This will be saved
                  locally for this station session and sent as `accepted_by` on
                  each accept.
                </p>
                {sessionError && (
                  <p className="text-sm text-red-700">{sessionError}</p>
                )}
              </div>

              <Button onClick={beginStationSession}>Start Session</Button>
            </CardContent>
          </Card>

          {loadError && (
            <Card className="rounded-[1.7rem] border-red-200">
              <CardHeader>
                <CardTitle>Production Station</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-red-700">
                {loadError}
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    );
  }

  if (loadError && !hasStableCurrentPrediction) {
    return (
      <main className={`min-h-screen bg-transparent p-6 ${className}`}>
        <Card className="mx-auto max-w-3xl rounded-[1.7rem] border-red-200">
          <CardHeader>
            <CardTitle>Production Station</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-red-700">{loadError}</CardContent>
        </Card>
      </main>
    );
  }

  if (!currentItem || !prediction || !displayRulesResult || !predictionMatchesCurrent) {
    return (
      <main className={`min-h-screen bg-transparent p-6 ${className}`}>
        <Card className="mx-auto max-w-3xl rounded-[1.7rem]">
          <CardHeader>
            <CardTitle>Production Station</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-zinc-600">
            Loading item classification and tag metadata.
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className={`min-h-screen bg-transparent px-6 py-5 ${className}`}>
      <div className="mx-auto max-w-[1440px] space-y-5">
        {loadError && (
          <Card className="rounded-[1.7rem] border-amber-200 bg-amber-50/90">
            <CardHeader>
              <CardTitle>Production Station</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-amber-900">
              {loadError}
            </CardContent>
          </Card>
        )}
        <div className="overflow-hidden rounded-[1.95rem] border border-white/80 bg-white/92 p-5 shadow-[0_20px_55px_-34px_rgba(15,38,66,0.34)]">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <Badge
                variant="outline"
                className="bg-sky-50 text-sky-800 shadow-none"
              >
                Live operator workflow
              </Badge>
              <h1 className="mt-3 text-3xl font-semibold text-slate-950">
                Production Station
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600 md:text-base">
                Inspect, classify, route, and tag donation intake before
                Product-On-Hand reporting. The flow stays recognizable; the UI
                now reads more clearly in a presentation setting.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <div className="rounded-[1.35rem] border border-sky-100 bg-[linear-gradient(180deg,rgba(233,245,255,0.92)_0%,rgba(255,255,255,0.98)_100%)] px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Station
                </div>
                <div className="mt-2 text-base font-semibold text-slate-950">
                  {STATION_LABEL}
                </div>
                <div className="text-sm text-slate-600">{STATION_ID}</div>
              </div>
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Operator
                </div>
                <div className="mt-2 text-base font-semibold text-slate-950">
                  {operatorAlias}
                </div>
                <div className="text-sm text-slate-600">Saved for this session</div>
              </div>
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Processed
                </div>
                <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                  {processedItems.length}
                </div>
                <div className="text-sm text-slate-600">Accepted this session</div>
              </div>
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Backend
                </div>
                <div className="mt-2">
                  <Badge
                    className={
                      dataModeStatus.mode === "live"
                        ? "bg-emerald-100 text-emerald-900"
                        : dataModeStatus.mode === "checking"
                          ? "bg-amber-100 text-amber-950"
                          : "bg-red-100 text-red-950"
                    }
                  >
                    {dataModeStatus.mode === "live"
                      ? "Live backend"
                      : dataModeStatus.mode === "checking"
                        ? "Checking backend"
                        : "Mock fallback"}
                  </Badge>
                </div>
                <div className="mt-2 text-sm text-slate-600">
                  Health shown below
                </div>
              </div>
            </div>
          </div>

        <div
          className={`mt-5 rounded-[1.35rem] border px-4 py-3 text-sm ${
            dataModeStatus.mode === "live"
              ? "border-emerald-200 bg-emerald-50/90 text-emerald-950"
                : dataModeStatus.mode === "checking"
                  ? "border-amber-200 bg-amber-50/90 text-amber-950"
                  : "border-red-200 bg-red-50/90 text-red-950"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold">Station status</div>
              <Button variant="outline" size="sm" onClick={clearStationSession}>
                Change operator
              </Button>
            </div>
            <p className="mt-1">{dataModeStatus.message}</p>
          </div>
        </div>

        <RemoteCapturePanel
          session={captureSession}
          latestImageUrl={
            captureSession?.latest_capture?.image_url ??
            captureSession?.latest_preview?.image_url ??
            null
          }
          error={captureError}
          unavailableReason={remoteUnavailableReason}
        />

        <div className="grid gap-4 xl:grid-cols-[35fr_40fr_25fr]">
          <ItemDisplay
            items={allItems}
            currentItem={currentItem}
            currentIndex={currentItemIndex}
            processedImageIds={processedImageIds}
            onSelectItem={selectItem}
          />

          <div className="space-y-4">
            {(currentItem.source_type ?? "demo") === "capture" && (
              <Card className="rounded-[1.7rem] border-sky-200/90 bg-[linear-gradient(180deg,rgba(240,249,255,0.96)_0%,rgba(255,255,255,0.98)_100%)]">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    Live Capture Condition Gate
                  </CardTitle>
                  <CardDescription>
                    The vision model classifies the photo; the operator still controls the
                    intake condition so pricing and route logic stay believable.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Select
                    value={currentCaptureCondition ?? LIVE_CAPTURE_DEFAULT_CONDITION}
                    onValueChange={(value) => {
                      setCaptureConditionOverrides((current) => ({
                        ...current,
                        [currentItem.image_id]: value as Condition,
                      }));
                    }}
                  >
                    <SelectTrigger className="w-full bg-white">
                      <SelectValue placeholder="Select condition" />
                    </SelectTrigger>
                    <SelectContent>
                      {LIVE_CAPTURE_CONDITION_OPTIONS.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-sm leading-6 text-slate-600">
                    Current selection:{" "}
                    <span className="font-medium text-slate-900">
                      {
                        LIVE_CAPTURE_CONDITION_OPTIONS.find(
                          (option) => option.value === currentCaptureCondition,
                        )?.label
                      }
                    </span>
                    . Changing this reruns the live intake recommendation for
                    the phone image.
                  </p>
                </CardContent>
              </Card>
            )}
            <ItemClassification
              intake={prediction.intake}
              displayName={currentItemDisplayName}
            />
            <RouteRecommendation
              priceChannel={prediction.priceChannel}
              finalRoute={displayRulesResult.final_route}
              routeExplanation={displayRulesResult.route_explanation}
              warnings={displayRulesResult.warnings}
              staffOverrideAllowed={displayRulesResult.tag.staff_override_allowed}
            />
          </div>

          <div className="space-y-4">
            {ecommercePreview && (
              <Card className="overflow-hidden rounded-[1.7rem] border-sky-200/90 bg-[linear-gradient(180deg,rgba(237,247,255,0.96)_0%,rgba(255,255,255,0.98)_100%)]">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">E-Commerce Handoff</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-slate-700">
                  <div className="rounded-[1.2rem] border border-sky-200 bg-white p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Draft title
                    </div>
                    <div className="mt-1 font-medium text-slate-950">
                      {ecommercePreview.draftTitle}
                    </div>
                  </div>
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-[1.2rem] border border-sky-200 bg-white p-3">
                      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Category
                      </div>
                      <div className="mt-1">{ecommercePreview.draftCategory}</div>
                    </div>
                    <div className="rounded-[1.2rem] border border-sky-200 bg-white p-3">
                      <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                        Economics
                      </div>
                      <div className="mt-1 font-medium text-slate-950">
                        {currencyFormatter.format(
                          ecommercePreview.recommendedPrice,
                        )}{" "}
                        recommended
                      </div>
                      <div className="text-xs text-slate-500">
                        {currencyFormatter.format(
                          ecommercePreview.expectedNetRevenue,
                        )}{" "}
                        expected net revenue
                      </div>
                    </div>
                  </div>
                  <div className="rounded-[1.2rem] border border-sky-200 bg-white p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Condition note
                    </div>
                    <div className="mt-1">{ecommercePreview.conditionNote}</div>
                  </div>
                  <div className="rounded-[1.2rem] border border-sky-200 bg-white p-3">
                    <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                      Routing reason
                    </div>
                    <div className="mt-1">{ecommercePreview.routeReason}</div>
                  </div>
                  <p className="text-xs leading-5 text-slate-600">
                    Accepting this item saves a draft handoff for human review.
                    ThriftCycle does not publish listings.
                  </p>
                  <p className="text-xs leading-5 text-slate-500">
                    {ecommercePreview.laborShippingNote}
                  </p>
                </CardContent>
              </Card>
            )}

            <TagPreview tag={displayRulesResult.tag} />
            <ActionButtons
              currentRoute={displayRulesResult.final_route}
              accepted={accepted || isAccepting}
              canChangeSaleRoute={displayRulesResult.tag.staff_override_allowed}
              onAcceptDefault={() => void acceptCurrentItem()}
              onSubmitOverride={(overrideRoute, reason) =>
                void acceptCurrentItem({ overrideRoute, reason })
              }
            />
          </div>
        </div>

        <GaylordStrip
          categoryCode={prediction.intake.category_code}
          gaylords={gaylords}
        />
      </div>
    </main>
  );
}
