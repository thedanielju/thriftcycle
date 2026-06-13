import type { DashboardMetrics, ProcessedItem } from "@/types";
import { DEMO_REFERENCE_TIMESTAMP } from "@/types";
import { deriveDashboardMetrics } from "@/services/dashboardMetrics";
import { applyRules } from "@/services/rulesEngine";
import { MOCK_GAYLORDS } from "./mockGaylords";
import { MOCK_ITEMS } from "./mockItems";

const TIMESTAMP = DEMO_REFERENCE_TIMESTAMP;
const PRODUCTION_DATE = new Date(TIMESTAMP);

export const MOCK_PROCESSED_ITEMS: ProcessedItem[] = MOCK_ITEMS.map(
  (bundle) => ({
    item_id: bundle.intake.item_id,
    demo_item: bundle.demo_item,
    intake: bundle.intake,
    price_channel: bundle.price_channel,
    rules_result: applyRules(bundle.intake, bundle.price_channel, {
      productionDate: PRODUCTION_DATE,
    }),
    timestamp: TIMESTAMP,
  }),
);

export const MOCK_DASHBOARD: DashboardMetrics = deriveDashboardMetrics({
  processedItems: MOCK_PROCESSED_ITEMS,
  gaylords: MOCK_GAYLORDS,
  asOfTimestamp: TIMESTAMP,
  fallbackStaffingNote:
    "Cloth gaylord near full; stage a pickup before the afternoon donation wave.",
});
