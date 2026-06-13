import { lazy, Suspense, useEffect, useMemo, useReducer, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  createGaylord,
  getDataModeStatus,
  getDashboardMetrics,
  getDemoItems,
  getGaylords,
  subscribeToDataModeStatus,
  updateGaylordFullness,
} from "@/services/dataService";
import { buildDashboardMetrics } from "@/services/dashboardMetrics";
import { cn } from "@/lib/utils";
import type { DashboardMetrics, Gaylord, ProcessedItem } from "@/types";

type ActiveTab = "production" | "dashboard" | "gaylord-intake";

// we lazy-load each top-level tab so the initial bundle only carries the
// production station, the view operators land on first.
const ProductionStation = lazy(() => import("@/components/ProductionStation"));
const ManagerDashboard = lazy(() => import("@/components/ManagerDashboard"));
const GaylordIntake = lazy(() => import("@/components/GaylordIntake"));
const MobileCapturePage = lazy(() => import("@/components/MobileCapturePage"));

type AppState = {
  processedItems: ProcessedItem[];
  gaylords: Gaylord[];
  baseMetrics: DashboardMetrics | null;
  demoItemCount: number;
};

type AppAction =
  | {
      type: "initialize";
      gaylords: Gaylord[];
      baseMetrics: DashboardMetrics;
      demoItemCount: number;
    }
  | { type: "process_item"; processedItem: ProcessedItem }
  | { type: "create_gaylord"; gaylord: Gaylord }
  | {
      type: "update_gaylord_fullness";
      gaylordId: string;
      fullnessPercent: number;
    };

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: "production", label: "Production Station" },
  { id: "dashboard", label: "Manager Dashboard" },
  { id: "gaylord-intake", label: "Gaylord Intake" },
];

const TAB_COPY: Record<
  ActiveTab,
  { eyebrow: string; title: string; description: string }
> = {
  production: {
    eyebrow: "Floor Operations",
    title: "Production Station",
    description:
      "Keep the operator workflow fast, legible, and presentation-ready while preserving the live intake flow.",
  },
  dashboard: {
    eyebrow: "Management View",
    title: "Manager Dashboard",
    description:
      "Surface throughput, capacity, and exceptions with clearer hierarchy and stronger signal-to-noise for review.",
  },
  "gaylord-intake": {
    eyebrow: "Container Control",
    title: "Gaylord Intake",
    description:
      "Track fullness, create container records, and prep printable staging details without changing the intake contract.",
  },
};

const INITIAL_STATE: AppState = {
  processedItems: [],
  gaylords: [],
  baseMetrics: null,
  demoItemCount: 10,
};

const INITIAL_LOADED_TABS: Record<ActiveTab, boolean> = {
  production: true,
  dashboard: false,
  "gaylord-intake": false,
};

function resolveGaylordStatus(
  gaylord: Gaylord,
  fullnessPercent: number,
): Gaylord["status"] {
  if (fullnessPercent >= 100) {
    return "full";
  }

  if (gaylord.status === "full") {
    return "open";
  }

  return gaylord.status;
}

function updateGaylordAfterProcessing(
  gaylords: Gaylord[],
  item: ProcessedItem,
) {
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
      status: resolveGaylordStatus(gaylord, fullness),
    };
  });
}

function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "initialize":
      return {
        ...state,
        gaylords: action.gaylords,
        baseMetrics: action.baseMetrics,
        demoItemCount: action.demoItemCount,
      };

    // every accepted item flows through this one path so the item list and the
    // gaylord fullness it nudges always update from the same dispatch.
    case "process_item":
      if (
        state.processedItems.some(
          (item) => item.item_id === action.processedItem.item_id,
        )
      ) {
        return state;
      }

      return {
        ...state,
        processedItems: [action.processedItem, ...state.processedItems],
        gaylords: updateGaylordAfterProcessing(
          state.gaylords,
          action.processedItem,
        ),
      };

    case "create_gaylord":
      return {
        ...state,
        gaylords: [action.gaylord, ...state.gaylords],
      };

    case "update_gaylord_fullness":
      return {
        ...state,
        gaylords: state.gaylords.map((gaylord) =>
          gaylord.gaylord_id === action.gaylordId
            ? {
                ...gaylord,
                fullness_percent: action.fullnessPercent,
                status: resolveGaylordStatus(gaylord, action.fullnessPercent),
              }
            : gaylord,
        ),
      };

    default:
      return state;
  }
}

function MainAppShell() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("production");
  const [loadedTabs, setLoadedTabs] =
    useState<Record<ActiveTab, boolean>>(INITIAL_LOADED_TABS);
  const [state, dispatch] = useReducer(appReducer, INITIAL_STATE);
  const [dataModeStatus, setDataModeStatus] = useState(() =>
    getDataModeStatus(),
  );
  const [startupState, setStartupState] = useState<
    "checking" | "ready" | "error"
  >("checking");
  const [startupError, setStartupError] = useState<string | null>(null);

  useEffect(() => subscribeToDataModeStatus(setDataModeStatus), []);

  useEffect(() => {
    let mounted = true;

    Promise.all([getGaylords(), getDashboardMetrics(), getDemoItems()])
      .then(([loadedGaylords, loadedMetrics, loadedDemoItems]) => {
        if (!mounted) return;

        dispatch({
          type: "initialize",
          gaylords: loadedGaylords,
          baseMetrics: loadedMetrics,
          demoItemCount: loadedDemoItems.length,
        });
        setStartupError(null);
        setStartupState("ready");
      })
      .catch((error: unknown) => {
        if (!mounted) return;

        setStartupError(
          error instanceof Error
            ? error.message
            : "Startup data could not be loaded.",
        );
        setStartupState("error");
      });

    return () => {
      mounted = false;
    };
  }, []);

  const dashboardMetrics = useMemo(
    () =>
      buildDashboardMetrics({
        baseMetrics: state.baseMetrics,
        processedItems: state.processedItems,
        gaylords: state.gaylords,
      }),
    [state.baseMetrics, state.gaylords, state.processedItems],
  );
  const remainingItems = Math.max(
    0,
    state.demoItemCount - state.processedItems.length,
  );
  const activeTabCopy = TAB_COPY[activeTab];
  const shellStatus = useMemo(() => {
    if (startupState === "checking") {
      return {
        badge: "Checking Backend",
        badgeClassName: "border border-amber-200 bg-amber-50 text-amber-950",
        panelClassName:
          "border-amber-200 bg-amber-50/90 text-amber-950 shadow-[0_18px_40px_-32px_rgba(180,83,9,0.55)]",
        title: "Checking live backend access",
        body: "Startup is verifying whether this browser session can reach the protected API.",
      };
    }

    if (startupState === "error") {
      return {
        badge: "Startup Error",
        badgeClassName: "border border-red-200 bg-red-50 text-red-950",
        panelClassName:
          "border-red-200 bg-red-50/92 text-red-950 shadow-[0_18px_40px_-32px_rgba(190,24,93,0.55)]",
        title: "Startup failed before the demo path was confirmed",
        body:
          startupError ??
          "Startup data could not be loaded from either the backend or the local fallback path.",
      };
    }

    if (dataModeStatus.mode === "live") {
      return {
        badge: "Live Backend",
        badgeClassName: "border border-emerald-200 bg-emerald-50 text-emerald-950",
        panelClassName:
          "border-emerald-200 bg-emerald-50/90 text-emerald-950 shadow-[0_18px_40px_-32px_rgba(22,101,52,0.45)]",
        title: "Live backend mode",
        body: dataModeStatus.message,
      };
    }

    return {
      badge: "Mock Fallback",
      badgeClassName: "border border-red-200 bg-red-50 text-red-950",
      panelClassName:
        "border-red-200 bg-red-50/92 text-red-950 shadow-[0_18px_40px_-32px_rgba(190,24,93,0.55)]",
      title: "Mock fallback mode",
      body: dataModeStatus.message,
    };
  }, [dataModeStatus.message, dataModeStatus.mode, startupError, startupState]);

  async function handleCreateGaylord(gaylord: Gaylord) {
    const persisted = await createGaylord(gaylord);
    dispatch({ type: "create_gaylord", gaylord: persisted });
  }

  async function handleUpdateGaylordFullness(
    gaylordId: string,
    fullnessPercent: number,
  ) {
    const persisted = await updateGaylordFullness(gaylordId, fullnessPercent);
    dispatch({
      type: "update_gaylord_fullness",
      gaylordId: persisted.gaylord_id,
      fullnessPercent: persisted.fullness_percent,
    });
  }

  function handleTabChange(nextTab: ActiveTab) {
    setActiveTab(nextTab);
    setLoadedTabs((current) =>
      current[nextTab]
        ? current
        : {
            ...current,
            [nextTab]: true,
          },
    );
  }

  const tabLoadingFallback = (
    <div className="min-h-[320px] rounded-[1.75rem] border border-white/80 bg-white/85 p-6 text-sm text-zinc-500 shadow-[0_18px_48px_-28px_rgba(15,38,66,0.28)]">
      Loading view...
    </div>
  );

  return (
    <div className="min-h-screen text-zinc-950">
      <nav className="sticky top-0 z-40 border-b border-sky-100/80 bg-white/82 text-zinc-950 backdrop-blur-xl">
        <div className="mx-auto max-w-[1480px] px-4 py-4 md:px-6">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex size-12 items-center justify-center rounded-[1.1rem] bg-[linear-gradient(160deg,#0d62df_0%,#5ca8ff_100%)] text-lg font-black text-white shadow-[0_16px_34px_-18px_rgba(13,98,223,0.8)]">
                TC
              </div>
              <div className="space-y-1">
                <div className="text-lg font-semibold">ThriftCycle</div>
                <div className="text-sm text-slate-500">
                  Goodwill-oriented operations demo for intake, routing, and
                  container readiness.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <Badge variant="outline" className="bg-white/75">
                thriftcycle.tech
              </Badge>
              <Badge variant="outline" className="bg-white/75">
                GGW-DC-01
              </Badge>
              <Badge variant="outline" className="bg-white/75">
                RDC 014
              </Badge>
              <Badge className={shellStatus.badgeClassName}>
                {shellStatus.badge}
              </Badge>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              const count =
                item.id === "production"
                  ? remainingItems
                  : item.id === "dashboard"
                    ? state.processedItems.length
                    : state.gaylords.length;

              return (
                <Button
                  key={item.id}
                  variant={active ? "default" : "outline"}
                  className={cn(
                    "h-auto min-w-[11rem] justify-between rounded-2xl px-4 py-3",
                    active
                      ? "bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)] text-white hover:bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)]"
                      : "border-sky-100 bg-white/90 text-slate-700 hover:border-sky-200 hover:bg-sky-50/80",
                  )}
                  onClick={() => handleTabChange(item.id)}
                >
                  <span className="text-left text-sm font-semibold">
                    {item.label}
                  </span>
                  <Badge
                    className={cn(
                      active
                        ? "border border-white/20 bg-white/18 text-white"
                        : "border border-slate-200 bg-slate-50 text-slate-700",
                    )}
                  >
                    {count}
                  </Badge>
                </Button>
              );
            })}
          </div>
        </div>
      </nav>

      <div className="space-y-4 px-4 pb-6 pt-4 md:px-6">
        <div className="mx-auto max-w-[1480px]">
          <div className="overflow-hidden rounded-[1.9rem] border border-white/80 bg-white/88 p-5 shadow-[0_20px_60px_-34px_rgba(15,38,66,0.32)]">
            <div className="flex flex-col gap-6 xl:flex-row xl:items-end xl:justify-between">
              <div className="max-w-3xl space-y-3">
                <Badge
                  variant="outline"
                  className="bg-sky-50 text-sky-800 shadow-none"
                >
                  {activeTabCopy.eyebrow}
                </Badge>
                <div>
                  <h1 className="text-3xl font-semibold text-slate-950 md:text-4xl">
                    {activeTabCopy.title}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 md:text-base">
                    {activeTabCopy.description}
                  </p>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-[1.4rem] border border-sky-100 bg-[linear-gradient(180deg,rgba(233,245,255,0.92)_0%,rgba(255,255,255,0.95)_100%)] px-4 py-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Remaining queue
                  </div>
                  <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                    {remainingItems}
                  </div>
                  <div className="text-sm text-slate-600">
                    Items left in the current demo set
                  </div>
                </div>
                <div className="rounded-[1.4rem] border border-white/80 bg-slate-50/80 px-4 py-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Processed today
                  </div>
                  <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                    {state.processedItems.length}
                  </div>
                  <div className="text-sm text-slate-600">
                    Accepted items in this browser session
                  </div>
                </div>
                <div className="rounded-[1.4rem] border border-white/80 bg-slate-50/80 px-4 py-3">
                  <div className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">
                    Open containers
                  </div>
                  <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                    {state.gaylords.filter((gaylord) => gaylord.status === "open").length}
                  </div>
                  <div className="text-sm text-slate-600">
                    Gaylords available for current staging
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-[1480px]">
          <div
            className={cn(
              "rounded-[1.5rem] border px-4 py-3",
              shellStatus.panelClassName,
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold">{shellStatus.title}</div>
              {dataModeStatus.lastPath && (
                <div className="text-xs opacity-80">
                  Last checked route: {dataModeStatus.lastPath}
                </div>
              )}
            </div>
            <p className="mt-1 text-sm">{shellStatus.body}</p>
          </div>
        </div>

        {loadedTabs.production && (
          <div className={cn(activeTab === "production" ? "block" : "hidden")}>
            <Suspense fallback={tabLoadingFallback}>
              <ProductionStation
                processedItems={state.processedItems}
                gaylords={state.gaylords}
                onProcessItem={(processedItem) =>
                  dispatch({ type: "process_item", processedItem })
                }
              />
            </Suspense>
          </div>
        )}

        {loadedTabs.dashboard && (
          <div className={cn(activeTab === "dashboard" ? "block" : "hidden")}>
            <Suspense fallback={tabLoadingFallback}>
              {dashboardMetrics && <ManagerDashboard metrics={dashboardMetrics} />}
            </Suspense>
          </div>
        )}

        {loadedTabs["gaylord-intake"] && (
          <div
            className={cn(activeTab === "gaylord-intake" ? "block" : "hidden")}
          >
            <Suspense fallback={tabLoadingFallback}>
              <GaylordIntake
                gaylords={state.gaylords}
                onCreateGaylord={handleCreateGaylord}
                onUpdateGaylordFullness={handleUpdateGaylordFullness}
              />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  );
}

export default function App() {
  // we detect the mobile capture companion straight from the path so it renders
  // standalone, without mounting the full operator shell behind it.
  const captureRouteMatch =
    typeof window !== "undefined"
      ? window.location.pathname.match(/^\/capture\/([^/]+)$/)
      : null;
  const captureSessionId = captureRouteMatch?.[1]
    ? decodeURIComponent(captureRouteMatch[1])
    : null;
  const captureSessionToken =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("token")
      : null;

  if (captureSessionId) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-zinc-950 px-4 py-6 text-sm text-white">
            Loading mobile capture companion...
          </div>
        }
      >
        {captureSessionToken ? (
          <MobileCapturePage
            sessionId={captureSessionId}
            sessionToken={captureSessionToken}
          />
        ) : (
          <div className="min-h-screen bg-zinc-950 px-4 py-6 text-white">
            This capture link is missing its session token.
          </div>
        )}
      </Suspense>
    );
  }

  return <MainAppShell />;
}
