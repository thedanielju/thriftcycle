import {
  CATEGORY_LABELS,
  DEMO_REFERENCE_TIMESTAMP,
  PICKUP_PRIORITY_THRESHOLDS,
  type CategoryBreakdown,
  type CategoryCode,
  type DashboardMetrics,
  type Gaylord,
  type ProcessedItem,
  type Route,
  type RouteBreakdown,
} from "@/types";

const SALVAGE_OR_RECYCLING_ROUTES: Route[] = [
  "textile_salvage",
  "book_salvage",
  "electronics_recycling",
  "plastic_film_recycling",
  "glass_recycling",
  "rigid_plastic_recycling",
  "paper_recycling",
];

const NON_REVENUE_ROUTES: Route[] = [
  ...SALVAGE_OR_RECYCLING_ROUTES,
  "trash",
  "reprocess",
  "special_handling",
];

// demo estimate only; this placeholder keeps live metrics aligned with mock data.
const DEMO_DIVERSION_LBS_PER_SALVAGE_OR_RECYCLING_ITEM = 3.2;

function roundCurrency(value: number) {
  return Math.round(value * 100) / 100;
}

function roundTenths(value: number) {
  return Math.round(value * 10) / 10;
}

export function getOpenGaylords(gaylords: Gaylord[]) {
  return gaylords.filter((gaylord) => gaylord.status === "open");
}

function countByRoute(items: ProcessedItem[]): RouteBreakdown {
  return items.reduce<RouteBreakdown>((counts, item) => {
    const route = item.rules_result.final_route;
    counts[route] = (counts[route] ?? 0) + 1;
    return counts;
  }, {});
}

function countByCategory(items: ProcessedItem[]): CategoryBreakdown {
  return items.reduce<CategoryBreakdown>((counts, item) => {
    const category = item.intake.category_code;
    counts[category] = (counts[category] ?? 0) + 1;
    return counts;
  }, {});
}

function getMaxFullness(gaylords: Gaylord[]) {
  return gaylords.reduce(
    (max, gaylord) => Math.max(max, gaylord.fullness_percent),
    0,
  );
}

export function getPickupPriority(
  gaylords: Gaylord[],
): DashboardMetrics["pickup_priority"] {
  const maxFullness = getMaxFullness(gaylords);

  if (maxFullness > PICKUP_PRIORITY_THRESHOLDS.critical) return "critical";
  if (maxFullness > PICKUP_PRIORITY_THRESHOLDS.high) return "high";
  if (maxFullness > PICKUP_PRIORITY_THRESHOLDS.medium) return "medium";
  return "low";
}

function getStaffingNote(
  items: ProcessedItem[],
  fallbackNote?: string,
) {
  if (items.length === 0) {
    return (
      fallbackNote ??
      "Monitor Product-On-Hand volume after the morning donation wave."
    );
  }

  const categoryBreakdown = countByCategory(items);
  const [categoryCode] =
    Object.entries(categoryBreakdown).sort((a, b) => b[1] - a[1])[0] ?? [];

  const label =
    CATEGORY_LABELS[(categoryCode as CategoryCode | undefined) ?? "C"] ??
    "Cloth";

  return `Add 1 production associate for ${label} tomorrow`;
}

export function isSalvageOrRecyclingRoute(route: Route) {
  return SALVAGE_OR_RECYCLING_ROUTES.includes(route);
}

function isRevenueRoute(route: Route) {
  return !NON_REVENUE_ROUTES.includes(route);
}

function calculateExpectedGrossRevenue(items: ProcessedItem[]) {
  return roundCurrency(
    items.reduce((total, item) => {
      if (!isRevenueRoute(item.rules_result.final_route)) {
        return total;
      }

      return (
        total +
        item.price_channel.recommended_price *
          item.price_channel.expected_sell_through
      );
    }, 0),
  );
}

function calculateExpectedNetRevenue(items: ProcessedItem[]) {
  return roundCurrency(
    items.reduce((total, item) => {
      if (!isRevenueRoute(item.rules_result.final_route)) {
        return total;
      }

      const expectedNetRevenue =
        item.price_channel.expected_net_revenue ??
        item.price_channel.expected_margin_dollars *
          item.price_channel.expected_sell_through;

      return total + expectedNetRevenue;
    }, 0),
  );
}

function getMetricsTimestamp(
  processedItems: ProcessedItem[],
  fallbackTimestamp = DEMO_REFERENCE_TIMESTAMP,
) {
  if (processedItems.length === 0) {
    return fallbackTimestamp;
  }

  return [...processedItems]
    .sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    )[0]?.timestamp ?? fallbackTimestamp;
}

export function deriveDashboardMetrics({
  processedItems,
  gaylords,
  asOfTimestamp = DEMO_REFERENCE_TIMESTAMP,
  fallbackStaffingNote,
}: {
  processedItems: ProcessedItem[];
  gaylords: Gaylord[];
  asOfTimestamp?: string;
  fallbackStaffingNote?: string;
}): DashboardMetrics {
  const ecommerceCandidates = processedItems.filter(
    (item) => item.rules_result.final_route === "ecommerce_candidate",
  ).length;
  const salvageRecycling = processedItems.filter((item) =>
    isSalvageOrRecyclingRoute(item.rules_result.final_route),
  ).length;
  const reprocessRequired = processedItems.filter(
    (item) => item.rules_result.final_route === "reprocess",
  ).length;

  return {
    as_of_timestamp: asOfTimestamp,
    open_gaylords: getOpenGaylords(gaylords),
    items_processed_today: processedItems.length,
    ecommerce_candidates_today: ecommerceCandidates,
    salvage_recycling_candidates_today: salvageRecycling,
    reprocess_required_today: reprocessRequired,
    pickup_priority: getPickupPriority(gaylords),
    staffing_note: getStaffingNote(processedItems, fallbackStaffingNote),
    expected_net_revenue_today: calculateExpectedNetRevenue(processedItems),
    expected_gross_revenue_today: calculateExpectedGrossRevenue(processedItems),
    landfill_diversion_estimate_lbs: roundTenths(
      salvageRecycling * DEMO_DIVERSION_LBS_PER_SALVAGE_OR_RECYCLING_ITEM,
    ),
    route_breakdown: countByRoute(processedItems),
    category_breakdown: countByCategory(processedItems),
    recent_items: [...processedItems].sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    ),
  };
}

export function buildDashboardMetrics({
  baseMetrics,
  processedItems,
  gaylords,
}: {
  baseMetrics: DashboardMetrics | null;
  processedItems: ProcessedItem[];
  gaylords: Gaylord[];
}): DashboardMetrics | null {
  if (processedItems.length === 0) {
    if (!baseMetrics) return null;

    return {
      ...baseMetrics,
      open_gaylords: getOpenGaylords(gaylords),
      pickup_priority: getPickupPriority(gaylords),
    };
  }

  return deriveDashboardMetrics({
    processedItems,
    gaylords,
    asOfTimestamp: getMetricsTimestamp(
      processedItems,
      baseMetrics?.as_of_timestamp ?? DEMO_REFERENCE_TIMESTAMP,
    ),
    fallbackStaffingNote: baseMetrics?.staffing_note,
  });
}
