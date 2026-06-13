import { useEffect, useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { DashboardMetricCard } from "@/components/DashboardMetricCard";
import { GaylordTable } from "@/components/GaylordTable";
import { RouteBreakdownChart } from "@/components/RouteBreakdownChart";
import { CategoryBreakdownChart } from "@/components/CategoryBreakdownChart";
import { DiversionCard } from "@/components/DiversionCard";
import { OperationsExceptionsCard } from "@/components/OperationsExceptionsCard";
import { RecentItemsTable } from "@/components/RecentItemsTable";
import {
  getDashboardMetrics,
  updateProcessedItemEcommerceHandoff,
} from "@/services/dataService";
import type { DashboardMetrics, ProcessedItem } from "@/types";

interface ManagerDashboardProps {
  metrics?: DashboardMetrics;
  loadMetrics?: () => Promise<DashboardMetrics>;
  className?: string;
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const priorityClasses: Record<DashboardMetrics["pickup_priority"], string> = {
  low: "bg-green-100 text-green-900",
  medium: "bg-amber-100 text-amber-900",
  high: "bg-orange-100 text-orange-900",
  critical: "bg-red-100 text-red-900",
};

const priorityCopy: Record<DashboardMetrics["pickup_priority"], string> = {
  low: "Pickup is not urgent.",
  medium: "Plan a pickup window.",
  high: "Stage pickup before the next donation wave.",
  critical: "Dispatch pickup support now.",
};

function applyHandoffOverrides(
  metrics: DashboardMetrics | undefined,
  overrides: Record<string, ProcessedItem["ecommerce_handoff"]>,
) {
  if (!metrics) {
    return metrics;
  }

  // we layer local handoff edits over the fetched metrics so a manager sees their
  // own review decisions immediately without waiting for the next dashboard load.
  return {
    ...metrics,
    recent_items: metrics.recent_items.map((item) =>
      item.item_id in overrides
        ? {
            ...item,
            ecommerce_handoff: overrides[item.item_id],
          }
        : item,
    ),
  };
}

function buildDraftNotes(item: ProcessedItem) {
  const handoff = item.ecommerce_handoff;
  if (!handoff) {
    return "";
  }

  return [
    `Title: ${handoff.draft_title}`,
    `Category: ${handoff.draft_category}`,
    `Condition note: ${handoff.condition_note}`,
    `Routing reason: ${item.rules_result.route_explanation}`,
    `Recommended price: ${currencyFormatter.format(
      item.price_channel.recommended_price,
    )}`,
    `Expected net revenue: ${currencyFormatter.format(
      item.price_channel.expected_net_revenue,
    )}`,
    `Labor/shipping note: ${handoff.labor_shipping_note}`,
    `Tag ID: ${item.tag_id ?? item.rules_result.tag.tag_id}`,
  ].join("\n");
}

export default function ManagerDashboard({
  metrics: metricsProp,
  loadMetrics = getDashboardMetrics,
  className = "",
}: ManagerDashboardProps) {
  const [loadedMetrics, setLoadedMetrics] = useState<
    DashboardMetrics | undefined
  >();
  const [error, setError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [handoffOverrides, setHandoffOverrides] = useState<
    Record<string, ProcessedItem["ecommerce_handoff"]>
  >({});
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [copiedItemId, setCopiedItemId] = useState<string | null>(null);
  const sourceMetrics = metricsProp ?? loadedMetrics;
  const metrics = useMemo(
    () => applyHandoffOverrides(sourceMetrics, handoffOverrides),
    [handoffOverrides, sourceMetrics],
  );
  const isLoading = !sourceMetrics && !error;

  useEffect(() => {
    if (metricsProp) {
      return;
    }

    let isMounted = true;

    loadMetrics()
      .then((nextMetrics) => {
        if (isMounted) {
          setLoadedMetrics(nextMetrics);
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (isMounted) {
          setError(
            reason instanceof Error
              ? reason.message
              : "Dashboard metrics could not be loaded.",
          );
        }
      });

    return () => {
      isMounted = false;
    };
  }, [loadMetrics, metricsProp]);

  useEffect(() => {
    if (!copiedItemId) {
      return;
    }

    const timeoutId = window.setTimeout(() => setCopiedItemId(null), 1800);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [copiedItemId]);

  const maxFullness = useMemo(
    () =>
      metrics?.open_gaylords.reduce(
        (max, gaylord) => Math.max(max, gaylord.fullness_percent),
        0,
      ) ?? 0,
    [metrics],
  );
  // we cap the review queue at four items so the dashboard surfaces only the most
  // pressing handoffs rather than the full pending backlog.
  const pendingEcommerceItems = useMemo(
    () =>
      (metrics?.recent_items ?? [])
        .filter((item) => item.ecommerce_handoff?.status === "pending_review")
        .slice(0, 4),
    [metrics],
  );

  async function handleCopyDraftNotes(item: ProcessedItem) {
    const notes = buildDraftNotes(item);
    if (!notes) {
      return;
    }

    try {
      await navigator.clipboard.writeText(notes);
      setCopiedItemId(item.item_id);
      setReviewError(null);
    } catch {
      setReviewError("Draft notes could not be copied from this browser session.");
    }
  }

  async function handleReviewAction(
    item: ProcessedItem,
    status: "ready_for_handoff" | "suppressed",
  ) {
    setBusyItemId(item.item_id);
    setReviewError(null);

    try {
      const updatedItem = await updateProcessedItemEcommerceHandoff(item, {
        status,
        review_note:
          status === "ready_for_handoff"
            ? "Ready from manager dashboard."
            : "Suppressed from manager dashboard.",
      });
      setHandoffOverrides((current) => ({
        ...current,
        [updatedItem.item_id]: updatedItem.ecommerce_handoff ?? null,
      }));
    } catch (reason: unknown) {
      setReviewError(
        reason instanceof Error
          ? reason.message
          : "The e-commerce handoff could not be updated.",
      );
    } finally {
      setBusyItemId(null);
    }
  }

  if (isLoading && !sourceMetrics) {
    return (
      <main className={`min-h-screen bg-transparent p-6 ${className}`}>
        <Card className="mx-auto max-w-5xl rounded-[1.7rem]">
          <CardHeader>
            <CardTitle>Manager Dashboard</CardTitle>
            <CardDescription>Loading operations metrics.</CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  if (error && !sourceMetrics) {
    return (
      <main className={`min-h-screen bg-transparent p-6 ${className}`}>
        <Card className="mx-auto max-w-5xl rounded-[1.7rem] border-red-200">
          <CardHeader>
            <CardTitle>Manager Dashboard</CardTitle>
            <CardDescription>{error}</CardDescription>
          </CardHeader>
        </Card>
      </main>
    );
  }

  if (!metrics) {
    return null;
  }

  return (
    <main className={`min-h-screen bg-transparent p-4 md:p-6 ${className}`}>
      <div className="mx-auto flex max-w-7xl flex-col gap-5">
        <header className="overflow-hidden rounded-[1.95rem] border border-white/80 bg-white/92 p-5 shadow-[0_20px_55px_-34px_rgba(15,38,66,0.34)]">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                ThriftCycle Operations
              </p>
              <h1 className="mt-2 text-3xl font-semibold tracking-normal text-slate-950">
                Manager Dashboard
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600 md:text-base">
                Clarified for presentation use: throughput, container readiness,
                and exception pressure stay visible without changing the current
                dashboard story.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Pickup priority
                </div>
                <div className="mt-2">
                  <Badge className={priorityClasses[metrics.pickup_priority]}>
                    {metrics.pickup_priority}
                  </Badge>
                </div>
              </div>
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Open containers
                </div>
                <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                  {metrics.open_gaylords.length}
                </div>
              </div>
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Review queue
                </div>
                <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                  {pendingEcommerceItems.length}
                </div>
              </div>
            </div>
          </div>
        </header>

        <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <DashboardMetricCard
            title="Items Processed"
            value={metrics.items_processed_today}
            description="today"
            detail="All categories"
          />
          <DashboardMetricCard
            title="E-Commerce Candidates"
            value={metrics.ecommerce_candidates_today}
            description="today"
            detail="Route for higher margin"
            tone="good"
          />
          <DashboardMetricCard
            title="Salvage + Recycling"
            value={metrics.salvage_recycling_candidates_today}
            description="Diverted items"
            detail="Material recovery"
            tone="warning"
          />
          <DashboardMetricCard
            title="Expected Net Revenue"
            value={currencyFormatter.format(metrics.expected_net_revenue_today)}
            description="today"
            detail={`Gross ${currencyFormatter.format(metrics.expected_gross_revenue_today)} before channel costs`}
            tone="good"
          />
        </section>

        <section className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-1">
            <Card className="rounded-[1.7rem] border-slate-200/80 bg-white/95">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle>Pickup Priority</CardTitle>
                    <CardDescription>{priorityCopy[metrics.pickup_priority]}</CardDescription>
                  </div>
                  <Badge className={priorityClasses[metrics.pickup_priority]}>
                    {metrics.pickup_priority}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-500">
                    Highest container fullness
                  </span>
                  <span className="font-semibold tabular-nums">
                    {maxFullness}%
                  </span>
                </div>
                <Progress value={maxFullness} className="[&>div]:bg-sky-600" />
                <p className="text-sm text-slate-600">
                  Product-On-Hand capacity is based on open ThriftCycle
                  containers and feeds the next-day transportation pickup list.
                </p>
              </CardContent>
            </Card>

            <Card className="rounded-[1.7rem] border-slate-200/80 bg-white/95">
              <CardHeader>
                <CardTitle>Staffing Recommendation</CardTitle>
                <CardDescription>Current floor action</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm leading-6 text-slate-700">
                  {metrics.staffing_note}
                </p>
                <p className="mt-2 text-xs text-slate-500">
                  Recommendation reflects category volume and current
                  ThriftCycle container capacity by RDC.
                </p>
              </CardContent>
            </Card>

            {pendingEcommerceItems.length > 0 && (
              <Card className="rounded-[1.7rem] border-sky-100/90 bg-[linear-gradient(180deg,rgba(237,247,255,0.96)_0%,rgba(255,255,255,0.98)_100%)]">
                <CardHeader>
                  <CardTitle>E-Commerce Review Queue</CardTitle>
                  <CardDescription>
                    Pending draft handoffs from the production station.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingEcommerceItems.map((item) => (
                    <div
                      key={item.item_id}
                      className="rounded-[1.3rem] border border-sky-100 bg-white p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium text-slate-950">
                            {item.ecommerce_handoff?.draft_title}
                          </div>
                          <div className="text-sm text-slate-500">
                            {item.ecommerce_handoff?.draft_category} | {item.item_id}
                          </div>
                        </div>
                        <Badge className="bg-blue-100 text-blue-900">
                          Pending Review
                        </Badge>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-700">
                        {item.ecommerce_handoff?.condition_note}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => void handleCopyDraftNotes(item)}
                        >
                          {copiedItemId === item.item_id
                            ? "Copied"
                            : "Copy Draft Notes"}
                        </Button>
                        <Button
                          size="sm"
                          onClick={() =>
                            void handleReviewAction(item, "ready_for_handoff")
                          }
                          disabled={busyItemId === item.item_id}
                        >
                          Mark Ready for Handoff
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            void handleReviewAction(item, "suppressed")
                          }
                          disabled={busyItemId === item.item_id}
                        >
                          Suppress Draft
                        </Button>
                      </div>
                    </div>
                  ))}
                  {reviewError && (
                    <p className="text-sm text-red-700">{reviewError}</p>
                  )}
                </CardContent>
              </Card>
            )}

            <DiversionCard
              divertedLbs={metrics.landfill_diversion_estimate_lbs}
              salvageRecyclingCount={
                metrics.salvage_recycling_candidates_today
              }
              totalItems={metrics.items_processed_today}
            />
            <OperationsExceptionsCard
              asOfTimestamp={metrics.as_of_timestamp}
              gaylords={metrics.open_gaylords}
              recentItems={metrics.recent_items}
              reprocessRequiredToday={metrics.reprocess_required_today}
            />
          </div>

          <GaylordTable gaylords={metrics.open_gaylords} />
        </section>

        <section className="grid gap-4 lg:grid-cols-2">
          <RouteBreakdownChart data={metrics.route_breakdown} />
          <CategoryBreakdownChart data={metrics.category_breakdown} />
        </section>

        <RecentItemsTable items={metrics.recent_items} />
      </div>
    </main>
  );
}
