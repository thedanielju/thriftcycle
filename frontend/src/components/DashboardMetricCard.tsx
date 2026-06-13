import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

type DashboardMetricCardTone = "default" | "good" | "warning" | "danger";

const toneClasses: Record<DashboardMetricCardTone, string> = {
  default: "border-slate-200/80 bg-white/96",
  good: "border-sky-200 bg-[linear-gradient(180deg,rgba(235,245,255,0.96)_0%,rgba(255,255,255,0.98)_100%)]",
  warning: "border-amber-200 bg-[linear-gradient(180deg,rgba(255,248,225,0.95)_0%,rgba(255,255,255,0.98)_100%)]",
  danger: "border-rose-200 bg-[linear-gradient(180deg,rgba(255,241,242,0.95)_0%,rgba(255,255,255,0.98)_100%)]",
};

const accentClasses: Record<DashboardMetricCardTone, string> = {
  default: "bg-slate-300",
  good: "bg-sky-500",
  warning: "bg-amber-500",
  danger: "bg-rose-500",
};

interface DashboardMetricCardProps {
  title: string;
  value: string | number;
  description?: string;
  detail?: string;
  tone?: DashboardMetricCardTone;
}

export function DashboardMetricCard({
  title,
  value,
  description,
  detail,
  tone = "default",
}: DashboardMetricCardProps) {
  return (
    <Card
      className={cn(
        "gap-3 overflow-hidden rounded-[1.5rem] py-4 shadow-[0_16px_40px_-28px_rgba(15,38,66,0.34)]",
        toneClasses[tone],
      )}
    >
      <div className={cn("h-1.5 w-full", accentClasses[tone])} />
      <CardHeader className="gap-1 px-5 pt-0">
        <CardDescription className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
          {title}
        </CardDescription>
        <CardTitle className="text-3xl tabular-nums text-slate-950">
          {value}
        </CardTitle>
      </CardHeader>
      {(description || detail) && (
        <CardContent className="space-y-1 px-5 text-sm">
          {description && <p className="font-medium text-slate-900">{description}</p>}
          {detail && <p className="text-slate-600">{detail}</p>}
        </CardContent>
      )}
    </Card>
  );
}
