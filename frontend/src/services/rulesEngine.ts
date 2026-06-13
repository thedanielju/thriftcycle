import type {
  CategoryCode,
  IntakePrediction,
  PriceChannelPrediction,
  Route,
  RulesResult,
  Tag,
  TagColor,
} from "@/types";

const TAG_COLOR_ROTATION: TagColor[] = [
  "blue",
  "purple",
  "pink",
  "green",
  "yellow",
  "orange",
];

const PROJECT_PREFIX = "THRIFTCYCLE";
const DEMO_LOCATION_ID = "GGW-DC-01";
const RULES_VERSION = "rules-v1";

const MATERIAL_RECOVERY_ROUTES: Route[] = [
  "book_salvage",
  "electronics_recycling",
  "plastic_film_recycling",
  "glass_recycling",
  "rigid_plastic_recycling",
  "paper_recycling",
];

function getISOWeekNumber(d: Date): number {
  const date = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
  );
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(
    ((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
}

export function computeTagColor(productionDate: Date): TagColor {
  const week = getISOWeekNumber(productionDate);
  return TAG_COLOR_ROTATION[week % 6];
}

function toISODate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy;
}

export function computeTagDates(productionDate: Date): {
  markdown_date: string;
  pull_date: string;
} {
  const base = new Date(
    Date.UTC(
      productionDate.getUTCFullYear(),
      productionDate.getUTCMonth(),
      productionDate.getUTCDate(),
    ),
  );
  return {
    markdown_date: toISODate(addDays(base, 28)),
    pull_date: toISODate(addDays(base, 35)),
  };
}

function isMaterialRecoveryRoute(route: Route): boolean {
  return MATERIAL_RECOVERY_ROUTES.includes(route);
}

function materialRecoveryExplanation(route: Route): string {
  switch (route) {
    case "electronics_recycling":
      return "GGW publicly lists Dell Reconnect electronics recycling; damaged electronics route there in this demo.";
    case "plastic_film_recycling":
      return "GGW publicly lists Trex plastic film recycling; clean bags and film route there in this demo.";
    case "glass_recycling":
      return "GGW publicly lists glass processing; unsellable glass routes to glass recycling in this demo.";
    case "rigid_plastic_recycling":
      return "GGW publicly lists rigid plastics recycling; unsellable rigid plastic routes there in this demo.";
    case "paper_recycling":
      return "GGW publicly lists paper and cardboard recycling; unsellable paper goods route there in this demo.";
    case "book_salvage":
      return "GGW publicly confirms salvage channels; damaged books route to book salvage for paper recovery in this demo.";
    default:
      return "Item routes to a public material recovery channel in this demo.";
  }
}

function getMaterialRecoveryRoute(
  intake: IntakePrediction,
  priceChannel: PriceChannelPrediction,
): Route | null {
  if (isMaterialRecoveryRoute(priceChannel.recommended_route)) {
    return priceChannel.recommended_route;
  }
  if (isMaterialRecoveryRoute(intake.route_hint)) {
    return intake.route_hint;
  }
  return null;
}

function buildDemoBarcodePayload({
  tagId,
  locationId,
  categoryCode,
  tagColor,
  productionDate,
  price,
  route,
}: {
  tagId: string;
  locationId: string;
  categoryCode: CategoryCode;
  tagColor: TagColor;
  productionDate: string;
  price: number;
  route: Route;
}): string {
  // demo-safe payload with operational fields only, not an actual ggw pos schema.
  return [
    PROJECT_PREFIX,
    tagId,
    locationId,
    categoryCode,
    tagColor.toUpperCase(),
    productionDate,
    price.toFixed(2),
    route.toUpperCase(),
  ].join("|");
}

export function determineRoute(
  intake: IntakePrediction,
  priceChannel: PriceChannelPrediction,
): { route: Route; explanation: string; warnings: string[] } {
  const warnings: string[] = [];

  // 1. unsafe/unknown → special_handling.
  if (intake.condition === "unsafe_unknown") {
    const warning = "Item requires safety inspection before any channel.";
    warnings.push(warning);
    return {
      route: "special_handling",
      explanation: warning,
      warnings,
    };
  }

  // 2-5. damaged items route by category.
  if (intake.condition === "damaged") {
    const recoveryRoute = getMaterialRecoveryRoute(intake, priceChannel);

    if (intake.category_code === "C" || intake.category_code === "L") {
      return {
        route: "textile_salvage",
        explanation:
          "Damaged textile skips shelf labor and routes to textile salvage to recover material value.",
        warnings,
      };
    }
    if (intake.category_code === "B") {
      return {
        route: "book_salvage",
        explanation: materialRecoveryExplanation("book_salvage"),
        warnings,
      };
    }
    if (intake.category_code === "E") {
      return {
        route: "electronics_recycling",
        explanation: materialRecoveryExplanation("electronics_recycling"),
        warnings,
      };
    }
    if (recoveryRoute) {
      return {
        route: recoveryRoute,
        explanation: materialRecoveryExplanation(recoveryRoute),
        warnings,
      };
    }
    return {
      route: "trash",
      explanation:
        "Damaged item has no recoverable value in available channels; routing to disposal.",
      warnings,
    };
  }

  // 6. trust the price/channel model when confident and recommending a sale channel.
  if (
    priceChannel.confidence >= 0.65 &&
    priceChannel.recommended_route !== "trash" &&
    priceChannel.recommended_route !== "reprocess"
  ) {
    return {
      route: priceChannel.recommended_route,
      explanation: priceChannel.explanation,
      warnings,
    };
  }

  // 7. fall back to the intake model's route hint for sellable items.
  if (
    intake.route_hint &&
    (intake.condition === "excellent" ||
      intake.condition === "good" ||
      intake.condition === "fair")
  ) {
    return {
      route: intake.route_hint,
      explanation:
        "Price/channel model lacked confidence; following intake model route hint.",
      warnings,
    };
  }

  // 8. any remaining sellable item defaults to the sales floor.
  if (
    intake.condition === "excellent" ||
    intake.condition === "good" ||
    intake.condition === "fair"
  ) {
    return {
      route: "sales_floor",
      explanation: "Sellable item routes to sales floor by default.",
      warnings,
    };
  }

  // 9. last resort, send back for reprocessing.
  const warning = "Insufficient data for routing; send to reprocess.";
  warnings.push(warning);
  return {
    route: "reprocess",
    explanation: warning,
    warnings,
  };
}

export type RulesExecutionContext = {
  productionDate?: Date;
  locationId?: string;
};

export function applyRules(
  intake: IntakePrediction,
  priceChannel: PriceChannelPrediction,
  context: RulesExecutionContext = {},
): RulesResult {
  const productionDate = context.productionDate
    ? new Date(context.productionDate.getTime())
    : new Date();
  const tag_color = computeTagColor(productionDate);
  const { markdown_date, pull_date } = computeTagDates(productionDate);
  const routing = determineRoute(intake, priceChannel);

  const tag_id = `TAG-${intake.item_id}`;
  const production_date = toISODate(productionDate);
  const created_at = productionDate.toISOString();
  const location_id = context.locationId ?? DEMO_LOCATION_ID;
  const barcode_payload = buildDemoBarcodePayload({
    tagId: tag_id,
    locationId: location_id,
    categoryCode: intake.category_code,
    tagColor: tag_color,
    productionDate: production_date,
    price: priceChannel.recommended_price,
    route: routing.route,
  });

  const tag: Tag = {
    project_prefix: PROJECT_PREFIX,
    tag_id,
    item_id: intake.item_id,
    location_id,
    category_code: intake.category_code,
    tag_color,
    price: priceChannel.recommended_price,
    production_date,
    markdown_date,
    pull_date,
    barcode_payload,
    route: routing.route,
    staff_override_allowed: true,
  };

  return {
    rules_result_id: `RULES-${intake.item_id}`,
    item_id: intake.item_id,
    intake_prediction_id: intake.prediction_id,
    price_channel_prediction_id: priceChannel.prediction_id,
    rules_version: RULES_VERSION,
    created_at,
    tag,
    final_route: routing.route,
    route_explanation: routing.explanation,
    warnings: routing.warnings,
  };
}
