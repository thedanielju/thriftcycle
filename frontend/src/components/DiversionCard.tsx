import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

interface DiversionCardProps {
  divertedLbs: number;
  salvageRecyclingCount: number;
  totalItems: number;
}

export function DiversionCard({
  divertedLbs,
  salvageRecyclingCount,
  totalItems,
}: DiversionCardProps) {
  const diversionRate =
    totalItems > 0 ? Math.round((salvageRecyclingCount / totalItems) * 100) : 0;

  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-emerald-200/90 bg-[linear-gradient(180deg,rgba(236,253,245,0.96)_0%,rgba(255,255,255,0.98)_100%)]">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Landfill Diversion</CardTitle>
            <CardDescription>Salvage and recycling impact today</CardDescription>
          </div>
          <Badge className="bg-emerald-100 text-emerald-900">
            {diversionRate}%
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <div className="text-3xl font-semibold tabular-nums text-slate-950">
            {divertedLbs.toLocaleString()} lbs
          </div>
          <p className="text-sm text-slate-600">
            Estimated material kept out of disposal.
          </p>
        </div>
        <Progress value={diversionRate} className="[&>div]:bg-emerald-600" />
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-2xl border border-emerald-100 bg-white/70 p-3">
            <p className="text-slate-500">Diverted items</p>
            <p className="font-semibold tabular-nums text-slate-950">
              {salvageRecyclingCount}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-100 bg-white/70 p-3">
            <p className="text-slate-500">Total processed</p>
            <p className="font-semibold tabular-nums text-slate-950">
              {totalItems}
            </p>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
