import { AlertTriangle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { CategoryCode, Condition, IntakePrediction } from "@/types";
import { cn } from "@/lib/utils";

type ItemClassificationProps = {
  intake: IntakePrediction;
  displayName?: string;
};

const categoryClasses: Record<CategoryCode, string> = {
  B: "bg-amber-100 text-amber-900",
  S: "bg-sky-100 text-sky-900",
  C: "bg-blue-100 text-blue-900",
  M: "bg-zinc-100 text-zinc-900",
  L: "bg-emerald-100 text-emerald-900",
  E: "bg-violet-100 text-violet-900",
  EXT: "bg-slate-100 text-slate-900",
};

const conditionClasses: Record<Condition, string> = {
  excellent: "bg-green-100 text-green-900",
  good: "bg-blue-100 text-blue-900",
  fair: "bg-yellow-100 text-yellow-900",
  damaged: "bg-orange-100 text-orange-900",
  unsafe_unknown: "bg-red-100 text-red-900",
};

function titleCase(value: string) {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function ItemClassification({
  intake,
  displayName,
}: ItemClassificationProps) {
  const confidence = Math.round(intake.confidence * 100);

  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-sky-100/80 bg-white/95 py-4">
      <CardHeader className="px-5 pb-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Classification</CardTitle>
          <Badge variant="outline" className="bg-slate-50">
            Vision intake model
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 px-5">
        <div>
          <div className="text-3xl font-semibold leading-tight text-slate-950">
            {displayName ?? titleCase(intake.fine_class)}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge className={cn(categoryClasses[intake.category_code])}>
              {intake.category_code} — {intake.category_label}
            </Badge>
            <Badge className={cn(conditionClasses[intake.condition])}>
              {titleCase(intake.condition)}
            </Badge>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-700">AI confidence</span>
            <span className="font-mono font-semibold">{confidence}%</span>
          </div>
          <Progress value={confidence} className="[&>div]:bg-sky-600" />
        </div>

        {intake.missing_information.length > 0 && (
          <div className="rounded-[1.2rem] border border-amber-200 bg-amber-50/80 p-3">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-amber-900">
              Missing information
            </div>
            <div className="flex flex-wrap gap-2">
              {intake.missing_information.map((info) => (
                <Badge key={info} className="bg-amber-100 text-amber-900">
                  <AlertTriangle className="size-3" />
                  {info.replaceAll("_", " ")}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-[1.2rem] border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-500">
          Vision intake model: {intake.model_version}
        </div>
      </CardContent>
    </Card>
  );
}
