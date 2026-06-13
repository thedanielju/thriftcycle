import type { Gaylord } from "@/types";
import { CATEGORY_LABELS, DEMO_REFERENCE_TIMESTAMP } from "@/types";

const RDC_NUMBER = "014";
const LOCATION_ID = "GGW-DC-01";
const DATE_OPENED = DEMO_REFERENCE_TIMESTAMP.slice(0, 10);

export const MOCK_GAYLORDS: Gaylord[] = [
  {
    gaylord_id: "GL-20260418-014-C-001",
    rdc_number: RDC_NUMBER,
    location_id: LOCATION_ID,
    category_code: "C",
    category_label: CATEGORY_LABELS.C,
    date_opened: DATE_OPENED,
    fullness_percent: 82,
    status: "open",
    qr_payload: "THRIFTCYCLE|GAYLORD|GL-20260418-014-C-001|GGW-DC-01|C",
  },
  {
    gaylord_id: "GL-20260418-014-B-001",
    rdc_number: RDC_NUMBER,
    location_id: LOCATION_ID,
    category_code: "B",
    category_label: CATEGORY_LABELS.B,
    date_opened: DATE_OPENED,
    fullness_percent: 45,
    status: "open",
    qr_payload: "THRIFTCYCLE|GAYLORD|GL-20260418-014-B-001|GGW-DC-01|B",
  },
  {
    gaylord_id: "GL-20260418-014-S-001",
    rdc_number: RDC_NUMBER,
    location_id: LOCATION_ID,
    category_code: "S",
    category_label: CATEGORY_LABELS.S,
    date_opened: DATE_OPENED,
    fullness_percent: 67,
    status: "open",
    qr_payload: "THRIFTCYCLE|GAYLORD|GL-20260418-014-S-001|GGW-DC-01|S",
  },
  {
    gaylord_id: "GL-20260418-014-E-001",
    rdc_number: RDC_NUMBER,
    location_id: LOCATION_ID,
    category_code: "E",
    category_label: CATEGORY_LABELS.E,
    date_opened: DATE_OPENED,
    fullness_percent: 30,
    status: "open",
    qr_payload: "THRIFTCYCLE|GAYLORD|GL-20260418-014-E-001|GGW-DC-01|E",
  },
  {
    gaylord_id: "GL-20260418-014-M-001",
    rdc_number: RDC_NUMBER,
    location_id: LOCATION_ID,
    category_code: "M",
    category_label: CATEGORY_LABELS.M,
    date_opened: DATE_OPENED,
    fullness_percent: 55,
    status: "open",
    qr_payload: "THRIFTCYCLE|GAYLORD|GL-20260418-014-M-001|GGW-DC-01|M",
  },
];
