import { AlertTriangle, CheckCircle2 } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Gaylord, ProcessedItem } from "@/types";
import { cn } from "@/lib/utils";

type OperationsExceptionsCardProps = {
  asOfTimestamp: string;
  gaylords: Gaylord[];
  recentItems: ProcessedItem[];
  reprocessRequiredToday: number;
};

type ExceptionRow = {
  label: string;
  count: number;
  detail: string;
  tone: "critical" | "warning" | "review" | "clear";
};

const toneClasses: Record<ExceptionRow["tone"], string> = {
  critical: "border-red-200 bg-red-50 text-red-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  review: "border-blue-200 bg-blue-50 text-blue-900",
  clear: "border-emerald-200 bg-emerald-50 text-emerald-900",
};

const badgeClasses: Record<ExceptionRow["tone"], string> = {
  critical: "bg-red-100 text-red-900",
  warning: "bg-amber-100 text-amber-900",
  review: "bg-blue-100 text-blue-900",
  clear: "bg-emerald-100 text-emerald-900",
};

function daysOpen(dateOpened: string, asOfTimestamp: string) {
  const opened = new Date(`${dateOpened}T00:00:00`);
  if (Number.isNaN(opened.getTime())) return 0;

  const today = new Date(asOfTimestamp);
  if (Number.isNaN(today.getTime())) return 0;
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );

  return Math.max(
    0,
    Math.floor((startOfToday.getTime() - opened.getTime()) / 86_400_000),
  );
}

function getExceptionRows({
  asOfTimestamp,
  gaylords,
  recentItems,
  reprocessRequiredToday,
}: OperationsExceptionsCardProps): ExceptionRow[] {
  const unsafeElectronics = recentItems.filter(
    (item) =>
      item.intake.category_code === "E" &&
      (item.intake.condition === "unsafe_unknown" ||
        item.rules_result.final_route === "special_handling"),
  ).length;
  const missingTag = recentItems.filter(
    (item) =>
      item.intake.missing_information.length > 0 ||
      item.rules_result.final_route === "reprocess",
  ).length;
  const missingTagCount = Math.max(missingTag, reprocessRequiredToday);
  const overfullGaylords = gaylords.filter(
    (gaylord) =>
      gaylord.fullness_percent >= 90 || gaylord.status === "full",
  ).length;
  const staleGaylords = gaylords.filter(
    (gaylord) => daysOpen(gaylord.date_opened, asOfTimestamp) >= 3,
  ).length;
  const manualOverrideNeeded = recentItems.filter(
    (item) =>
      item.rules_result.warnings.length > 0 ||
      item.rules_result.final_route === "special_handling",
  ).length;

  return [
    {
      label: "Unsafe electronics",
      count: unsafeElectronics,
      detail:
        unsafeElectronics > 0
          ? "Hold in special handling until power and cord checks are logged."
          : "No electrical safety holds in the current queue.",
      tone: unsafeElectronics > 0 ? "critical" : "clear",
    },
    {
      label: "Missing tag",
      count: missingTagCount,
      detail:
        missingTagCount > 0
          ? "Send items without complete tag data back through reprocess."
          : "No reprocess-required tag gaps in recent intake.",
      tone: missingTagCount > 0 ? "warning" : "clear",
    },
    {
      label: "Overfull Gaylord",
      count: overfullGaylords,
      detail:
        overfullGaylords > 0
          ? "Stage containers above 90% for pickup or overflow transfer."
          : "No container is over the 90% action threshold.",
      tone: overfullGaylords > 0 ? "critical" : "clear",
    },
    {
      label: "Stale Gaylord",
      count: staleGaylords,
      detail:
        staleGaylords > 0
          ? "Review open containers older than three days before close."
          : "Open containers are inside the three-day review window.",
      tone: staleGaylords > 0 ? "warning" : "clear",
    },
    {
      label: "Manual override needed",
      count: manualOverrideNeeded,
      detail:
        manualOverrideNeeded > 0
          ? "Supervisor review needed where rule warnings changed the route."
          : "No supervisor route review is pending.",
      tone: manualOverrideNeeded > 0 ? "review" : "clear",
    },
  ];
}

export function OperationsExceptionsCard(props: OperationsExceptionsCardProps) {
  const rows = getExceptionRows(props);
  const openCount = rows.reduce((sum, row) => sum + row.count, 0);

  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-slate-200/80 bg-white/94">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Operations Exceptions</CardTitle>
            <CardDescription>
              Scan-first issues from intake, routing, and open containers
            </CardDescription>
          </div>
          <Badge
            className={
              openCount > 0
                ? "bg-red-100 text-red-900"
                : "bg-emerald-100 text-emerald-900"
            }
          >
            {openCount} open
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className={cn(
              "flex items-start gap-3 rounded-2xl border p-3.5",
              toneClasses[row.tone],
            )}
          >
            {row.count > 0 ? (
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">{row.label}</p>
                <Badge className={badgeClasses[row.tone]}>{row.count}</Badge>
              </div>
              <p className="mt-1 text-xs leading-5 opacity-80">{row.detail}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
