import { AlertTriangle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  PICKUP_PRIORITY_THRESHOLDS,
  type CategoryCode,
  type Gaylord,
} from "@/types";
import { cn } from "@/lib/utils";

type GaylordStripProps = {
  categoryCode: CategoryCode;
  gaylords: Gaylord[];
};

function getFullnessClass(fullness: number) {
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.critical) {
    return "[&>div]:bg-red-600";
  }
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.high) {
    return "[&>div]:bg-amber-500";
  }
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.medium) {
    return "[&>div]:bg-yellow-500";
  }
  return "[&>div]:bg-green-600";
}

export function GaylordStrip({ categoryCode, gaylords }: GaylordStripProps) {
  const gaylord = gaylords
    .filter(
      (candidate) =>
        candidate.category_code === categoryCode && candidate.status === "open",
    )
    .sort((a, b) => b.fullness_percent - a.fullness_percent)[0];

  if (!gaylord) {
    return (
      <div className="rounded-[1.6rem] border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 shadow-[0_14px_30px_-24px_rgba(180,83,9,0.5)]">
        No open Gaylord is linked to category {categoryCode}. Create one in
        Gaylord Intake before physical staging.
      </div>
    );
  }

  return (
    <div className="rounded-[1.7rem] border border-slate-200/90 bg-white/92 px-4 py-4 shadow-[0_16px_36px_-28px_rgba(15,38,66,0.3)]">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
            Active staging container
          </div>
          <div className="mt-1 truncate font-mono text-sm font-semibold text-slate-950">
            {gaylord.gaylord_id}
          </div>
          <div className="mt-1 text-sm text-slate-600">
            RDC {gaylord.rdc_number} | {gaylord.category_code} —{" "}
            {gaylord.category_label}
          </div>
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Progress
            value={gaylord.fullness_percent}
            className={cn("max-w-sm", getFullnessClass(gaylord.fullness_percent))}
          />
          <div className="w-14 text-right font-mono text-sm font-semibold text-slate-950">
            {gaylord.fullness_percent}%
          </div>
        </div>
        {gaylord.fullness_percent > PICKUP_PRIORITY_THRESHOLDS.high ? (
          <Badge
            className={
              gaylord.fullness_percent > PICKUP_PRIORITY_THRESHOLDS.critical
                ? "bg-red-100 text-red-900"
                : "bg-amber-100 text-amber-900"
            }
          >
            <AlertTriangle className="size-3" />
            {gaylord.fullness_percent > PICKUP_PRIORITY_THRESHOLDS.critical
              ? "Critical capacity"
              : "Pickup soon"}
          </Badge>
        ) : (
          <Badge variant="outline" className="bg-slate-50">
            Ready for intake
          </Badge>
        )}
      </div>
    </div>
  );
}
