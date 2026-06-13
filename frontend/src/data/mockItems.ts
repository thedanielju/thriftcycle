import type {
  DemoItem,
  IntakePrediction,
  PriceChannelPrediction,
} from "@/types";
import { CATEGORY_LABELS, DEMO_REFERENCE_TIMESTAMP } from "@/types";

const INTAKE_MODEL_VERSION = "intake-v0.3.2";
const PRICE_CHANNEL_MODEL_VERSION = "pricing-v0.2.1";
const INTAKE_RUN_ID = "intake-demo-run-2026-04-18";
const PRICE_CHANNEL_RUN_ID = "pricing-demo-run-2026-04-18";
const DEMO_CREATED_AT = DEMO_REFERENCE_TIMESTAMP;
const DEMO_ASSET_BASE_PATH = "/demo-assets";

export interface MockItemBundle {
  demo_item: DemoItem;
  intake: IntakePrediction;
  price_channel: PriceChannelPrediction;
}

type MockIntakeSeed = Omit<
  IntakePrediction,
  "prediction_id" | "run_id" | "created_at" | "category_label"
> & {
  category_label?: string;
};

type MockPriceChannelSeed = Omit<
  PriceChannelPrediction,
  | "prediction_id"
  | "run_id"
  | "created_at"
  | "expected_margin_dollars"
  | "expected_margin_rate"
  | "channel_cost_estimate"
  | "expected_net_revenue"
> & {
  expected_margin_rate: number;
};

type MockItemSeed = {
  demo_item: DemoItem;
  intake: MockIntakeSeed;
  price_channel: MockPriceChannelSeed;
};

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function buildDemoImageUrl(imageId: string): string {
  return `${DEMO_ASSET_BASE_PATH}/${imageId}.jpg`;
}

function buildMockIntakePrediction(seed: MockIntakeSeed): IntakePrediction {
  return {
    ...seed,
    prediction_id: `intake-prediction-${seed.item_id}`,
    category_label: CATEGORY_LABELS[seed.category_code],
    model_version: INTAKE_MODEL_VERSION,
    run_id: INTAKE_RUN_ID,
    created_at: DEMO_CREATED_AT,
  };
}

function buildMockPriceChannelPrediction(
  seed: MockPriceChannelSeed,
): PriceChannelPrediction {
  const { expected_margin_rate: expectedMarginRate, ...rest } = seed;
  const expectedMarginDollars = roundCurrency(
    rest.recommended_price * expectedMarginRate,
  );

  return {
    ...rest,
    prediction_id: `price-channel-prediction-${seed.item_id}`,
    expected_margin_dollars: expectedMarginDollars,
    expected_margin_rate: expectedMarginRate,
    channel_cost_estimate: roundCurrency(
      Math.max(rest.recommended_price - expectedMarginDollars, 0),
    ),
    expected_net_revenue: roundCurrency(
      expectedMarginDollars * rest.expected_sell_through,
    ),
    model_version: PRICE_CHANNEL_MODEL_VERSION,
    run_id: PRICE_CHANNEL_RUN_ID,
    created_at: DEMO_CREATED_AT,
  };
}

function buildMockBundle(seed: MockItemSeed): MockItemBundle {
  return {
    demo_item: seed.demo_item,
    intake: buildMockIntakePrediction(seed.intake),
    price_channel: buildMockPriceChannelPrediction(seed.price_channel),
  };
}

const MOCK_ITEM_SEEDS: MockItemSeed[] = [
  // 1. patagonia winter jacket → e-commerce candidate.
  {
    demo_item: {
      image_id: "demo-01",
      image_url: buildDemoImageUrl("demo-01"),
      fine_class: "winter jacket",
      category_code: "C",
      condition: "good",
      brand_signal: "Patagonia",
      staff_note: "Clean, intact zipper, tags removed but logo clearly visible.",
    },
    intake: {
      item_id: "item-demo-01",
      image_id: "demo-01",
      fine_class: "winter jacket",
      category_code: "C",
      category_label: CATEGORY_LABELS.C,
      condition: "good",
      route_hint: "ecommerce_candidate",
      confidence: 0.91,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-01",
      recommended_route: "ecommerce_candidate",
      price_low: 38,
      price_high: 72,
      recommended_price: 55,
      expected_sell_through: 0.74,
      expected_margin_rate: 0.62,
      confidence: 0.86,
      explanation:
        "High-value outerwear performs better online than on the sales floor.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 2. generic cotton t-shirt → sales floor.
  {
    demo_item: {
      image_id: "demo-02",
      image_url: buildDemoImageUrl("demo-02"),
      fine_class: "t-shirt",
      category_code: "C",
      condition: "fair",
      brand_signal: "Generic",
      staff_note: "Light wear at collar; no stains or holes.",
    },
    intake: {
      item_id: "item-demo-02",
      image_id: "demo-02",
      fine_class: "t-shirt",
      category_code: "C",
      category_label: CATEGORY_LABELS.C,
      condition: "fair",
      route_hint: "sales_floor",
      confidence: 0.88,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-02",
      recommended_route: "sales_floor",
      price_low: 2,
      price_high: 5,
      recommended_price: 3.99,
      expected_sell_through: 0.68,
      expected_margin_rate: 0.41,
      confidence: 0.78,
      explanation:
        "Standard cloth item has strong floor sell-through in this category.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 3. torn bed sheet → textile salvage (damaged linen, rules override).
  {
    demo_item: {
      image_id: "demo-03",
      image_url: buildDemoImageUrl("demo-03"),
      fine_class: "bed sheet",
      category_code: "L",
      condition: "damaged",
      brand_signal: "",
      staff_note: "Visible tear across center, fabric thinning throughout.",
    },
    intake: {
      item_id: "item-demo-03",
      image_id: "demo-03",
      fine_class: "bed sheet",
      category_code: "L",
      category_label: CATEGORY_LABELS.L,
      condition: "damaged",
      route_hint: "textile_salvage",
      confidence: 0.83,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-03",
      recommended_route: "textile_salvage",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.72,
      explanation:
        "Damaged textile should skip shelf labor and route to textile salvage.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 4. hardcover novel → sales floor.
  {
    demo_item: {
      image_id: "demo-04",
      image_url: buildDemoImageUrl("demo-04"),
      fine_class: "hardcover",
      category_code: "B",
      condition: "good",
      brand_signal: "",
      staff_note: "Dust jacket intact, spine uncreased, no writing inside.",
    },
    intake: {
      item_id: "item-demo-04",
      image_id: "demo-04",
      fine_class: "hardcover",
      category_code: "B",
      category_label: CATEGORY_LABELS.B,
      condition: "good",
      route_hint: "sales_floor",
      confidence: 0.92,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-04",
      recommended_route: "sales_floor",
      price_low: 1.5,
      price_high: 3.99,
      recommended_price: 2.99,
      expected_sell_through: 0.63,
      expected_margin_rate: 0.38,
      confidence: 0.81,
      explanation:
        "Books in good condition sell reliably on the floor at low price points.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 5. nike running shoes → e-commerce candidate.
  {
    demo_item: {
      image_id: "demo-05",
      image_url: buildDemoImageUrl("demo-05"),
      fine_class: "sneakers",
      category_code: "S",
      condition: "good",
      brand_signal: "Nike",
      staff_note: "Soles show moderate wear; uppers clean, laces intact.",
    },
    intake: {
      item_id: "item-demo-05",
      image_id: "demo-05",
      fine_class: "sneakers",
      category_code: "S",
      category_label: CATEGORY_LABELS.S,
      condition: "good",
      route_hint: "ecommerce_candidate",
      confidence: 0.9,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-05",
      recommended_route: "ecommerce_candidate",
      price_low: 22,
      price_high: 48,
      recommended_price: 34,
      expected_sell_through: 0.71,
      expected_margin_rate: 0.58,
      confidence: 0.88,
      explanation:
        "Brand-name athletic shoes have strong e-commerce margins.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 6. broken toaster → special handling (unsafe_unknown).
  {
    demo_item: {
      image_id: "demo-06",
      image_url: buildDemoImageUrl("demo-06"),
      fine_class: "toaster",
      category_code: "E",
      condition: "unsafe_unknown",
      brand_signal: "",
      staff_note: "Frayed power cord; function unknown until bench tested.",
    },
    intake: {
      item_id: "item-demo-06",
      image_id: "demo-06",
      fine_class: "toaster",
      category_code: "E",
      category_label: CATEGORY_LABELS.E,
      condition: "unsafe_unknown",
      route_hint: "special_handling",
      confidence: 0.79,
      missing_information: ["power_test", "cord_integrity_check"],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-06",
      recommended_route: "special_handling",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.3,
      explanation:
        "Electronics with unknown functionality require testing before any sale channel.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 7. levi's denim jeans → sales floor.
  {
    demo_item: {
      image_id: "demo-07",
      image_url: buildDemoImageUrl("demo-07"),
      fine_class: "jeans",
      category_code: "C",
      condition: "excellent",
      brand_signal: "Levi's",
      staff_note: "No wear at hem or knees; original rivets present.",
    },
    intake: {
      item_id: "item-demo-07",
      image_id: "demo-07",
      fine_class: "jeans",
      category_code: "C",
      category_label: CATEGORY_LABELS.C,
      condition: "excellent",
      route_hint: "sales_floor",
      confidence: 0.89,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-07",
      recommended_route: "sales_floor",
      price_low: 6,
      price_high: 14,
      recommended_price: 9.99,
      expected_sell_through: 0.7,
      expected_margin_rate: 0.47,
      confidence: 0.74,
      explanation:
        "Premium denim in excellent condition sells reliably on the sales floor.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 8. glass vase → sales floor.
  {
    demo_item: {
      image_id: "demo-08",
      image_url: buildDemoImageUrl("demo-08"),
      fine_class: "vase",
      category_code: "M",
      condition: "good",
      brand_signal: "",
      staff_note: "No chips or cracks; minor surface scratches only.",
    },
    intake: {
      item_id: "item-demo-08",
      image_id: "demo-08",
      fine_class: "vase",
      category_code: "M",
      category_label: CATEGORY_LABELS.M,
      condition: "good",
      route_hint: "sales_floor",
      confidence: 0.84,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-08",
      recommended_route: "sales_floor",
      price_low: 3,
      price_high: 8,
      recommended_price: 4.99,
      expected_sell_through: 0.62,
      expected_margin_rate: 0.44,
      confidence: 0.76,
      explanation:
        "Housewares at this price point sell faster on the floor than online.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 9. stained towel → textile salvage (damaged linen).
  {
    demo_item: {
      image_id: "demo-09",
      image_url: buildDemoImageUrl("demo-09"),
      fine_class: "towel",
      category_code: "L",
      condition: "damaged",
      brand_signal: "",
      staff_note: "Permanent staining across body; fabric still intact.",
    },
    intake: {
      item_id: "item-demo-09",
      image_id: "demo-09",
      fine_class: "towel",
      category_code: "L",
      category_label: CATEGORY_LABELS.L,
      condition: "damaged",
      route_hint: "textile_salvage",
      confidence: 0.87,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-09",
      recommended_route: "textile_salvage",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.69,
      explanation:
        "Damaged linens have no resale value; textile salvage recovers material.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 10. children's book set → sales floor.
  {
    demo_item: {
      image_id: "demo-10",
      image_url: buildDemoImageUrl("demo-10"),
      fine_class: "book",
      category_code: "B",
      condition: "fair",
      brand_signal: "",
      staff_note: "Five-book set; covers show reader wear, pages complete.",
    },
    intake: {
      item_id: "item-demo-10",
      image_id: "demo-10",
      fine_class: "book",
      category_code: "B",
      category_label: CATEGORY_LABELS.B,
      condition: "fair",
      route_hint: "sales_floor",
      confidence: 0.86,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-10",
      recommended_route: "sales_floor",
      price_low: 1,
      price_high: 3,
      recommended_price: 1.99,
      expected_sell_through: 0.66,
      expected_margin_rate: 0.33,
      confidence: 0.8,
      explanation:
        "Children's book sets move quickly at low price points on the sales floor.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 11. cracked laptop → electronics recycling.
  {
    demo_item: {
      image_id: "demo-11",
      image_url: buildDemoImageUrl("demo-11"),
      fine_class: "laptop",
      category_code: "E",
      condition: "damaged",
      brand_signal: "Dell",
      staff_note: "Cracked screen, missing charger, battery status unknown.",
    },
    intake: {
      item_id: "item-demo-11",
      image_id: "demo-11",
      fine_class: "laptop",
      category_code: "E",
      category_label: CATEGORY_LABELS.E,
      condition: "damaged",
      route_hint: "electronics_recycling",
      confidence: 0.88,
      missing_information: ["battery_condition"],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-11",
      recommended_route: "electronics_recycling",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.82,
      explanation:
        "GGW publicly lists Dell Reconnect electronics recycling; damaged computers route there in this demo.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 12. clean plastic retail bags → trex plastic film recycling.
  {
    demo_item: {
      image_id: "demo-12",
      image_url: buildDemoImageUrl("demo-12"),
      fine_class: "plastic bag",
      category_code: "M",
      condition: "damaged",
      brand_signal: "",
      staff_note: "Clean, dry film bags separated from hard goods.",
    },
    intake: {
      item_id: "item-demo-12",
      image_id: "demo-12",
      fine_class: "plastic bag",
      category_code: "M",
      category_label: CATEGORY_LABELS.M,
      condition: "damaged",
      route_hint: "plastic_film_recycling",
      confidence: 0.84,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-12",
      recommended_route: "plastic_film_recycling",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.78,
      explanation:
        "GGW publicly lists Trex plastic film recycling; clean bags and film route there in this demo.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 13. chipped glass bowl → glass recycling.
  {
    demo_item: {
      image_id: "demo-13",
      image_url: buildDemoImageUrl("demo-13"),
      fine_class: "glassware",
      category_code: "M",
      condition: "damaged",
      brand_signal: "",
      staff_note: "Chipped rim makes it unsellable as housewares.",
    },
    intake: {
      item_id: "item-demo-13",
      image_id: "demo-13",
      fine_class: "glassware",
      category_code: "M",
      category_label: CATEGORY_LABELS.M,
      condition: "damaged",
      route_hint: "glass_recycling",
      confidence: 0.86,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-13",
      recommended_route: "glass_recycling",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.76,
      explanation:
        "GGW publicly lists glass processing; chipped unsellable glass routes to recycling in this demo.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 14. cracked storage tote → rigid plastic recycling.
  {
    demo_item: {
      image_id: "demo-14",
      image_url: buildDemoImageUrl("demo-14"),
      fine_class: "storage tote",
      category_code: "M",
      condition: "damaged",
      brand_signal: "",
      staff_note: "Large crack through one corner; lid missing.",
    },
    intake: {
      item_id: "item-demo-14",
      image_id: "demo-14",
      fine_class: "storage tote",
      category_code: "M",
      category_label: CATEGORY_LABELS.M,
      condition: "damaged",
      route_hint: "rigid_plastic_recycling",
      confidence: 0.82,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-14",
      recommended_route: "rigid_plastic_recycling",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.74,
      explanation:
        "GGW publicly lists rigid plastics recycling; unsellable hard plastic routes there in this demo.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 15. flattened cardboard bundle → paper recycling.
  {
    demo_item: {
      image_id: "demo-15",
      image_url: buildDemoImageUrl("demo-15"),
      fine_class: "cardboard",
      category_code: "M",
      condition: "damaged",
      brand_signal: "",
      staff_note: "Flattened boxes from intake staging, no resale value.",
    },
    intake: {
      item_id: "item-demo-15",
      image_id: "demo-15",
      fine_class: "cardboard",
      category_code: "M",
      category_label: CATEGORY_LABELS.M,
      condition: "damaged",
      route_hint: "paper_recycling",
      confidence: 0.89,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-15",
      recommended_route: "paper_recycling",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.81,
      explanation:
        "GGW publicly lists paper and cardboard recycling; flattened cardboard routes there in this demo.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },

  // 16. water-damaged textbook → book salvage.
  {
    demo_item: {
      image_id: "demo-16",
      image_url: buildDemoImageUrl("demo-16"),
      fine_class: "textbook",
      category_code: "B",
      condition: "damaged",
      brand_signal: "",
      staff_note: "Warped pages and marked workbook sections; not sellable.",
    },
    intake: {
      item_id: "item-demo-16",
      image_id: "demo-16",
      fine_class: "textbook",
      category_code: "B",
      category_label: CATEGORY_LABELS.B,
      condition: "damaged",
      route_hint: "book_salvage",
      confidence: 0.87,
      missing_information: [],
      model_version: INTAKE_MODEL_VERSION,
    },
    price_channel: {
      item_id: "item-demo-16",
      recommended_route: "book_salvage",
      price_low: 0,
      price_high: 0,
      recommended_price: 0,
      expected_sell_through: 0,
      expected_margin_rate: 0,
      confidence: 0.79,
      explanation:
        "Damaged books route to book salvage for paper recovery in this demo.",
      model_version: PRICE_CHANNEL_MODEL_VERSION,
    },
  },
];

export const MOCK_ITEMS: MockItemBundle[] = MOCK_ITEM_SEEDS.map(buildMockBundle);

export const MOCK_DEMO_ITEMS: DemoItem[] = MOCK_ITEMS.map((b) => b.demo_item);
export const MOCK_INTAKE_PREDICTIONS: IntakePrediction[] = MOCK_ITEMS.map(
  (b) => b.intake,
);
export const MOCK_PRICE_CHANNEL_PREDICTIONS: PriceChannelPrediction[] =
  MOCK_ITEMS.map((b) => b.price_channel);
