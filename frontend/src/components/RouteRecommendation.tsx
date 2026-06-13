import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { ROUTE_COLORS, ROUTE_LABELS, type PriceChannelPrediction, type Route } from "@/types";
import { cn } from "@/lib/utils";

type RouteRecommendationProps = {
  priceChannel: PriceChannelPrediction;
  finalRoute: Route;
  routeExplanation: string;
  warnings: string[];
  staffOverrideAllowed: boolean;
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function formatMargin(priceChannel: PriceChannelPrediction) {
  return currencyFormatter.format(priceChannel.expected_margin_dollars);
}

export function RouteRecommendation({
  priceChannel,
  finalRoute,
  routeExplanation,
  warnings,
  staffOverrideAllowed,
}: RouteRecommendationProps) {
  const sellThrough = Math.round(priceChannel.expected_sell_through * 100);
  const confidence = Math.round(priceChannel.confidence * 100);

  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-sky-100/80 bg-white/95 py-4">
      <CardHeader className="px-5 pb-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Route Recommendation</CardTitle>
          <Badge variant="outline" className="bg-slate-50">
            Pricing model
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-5">
        <div className="flex items-start justify-between gap-3">
          <Badge className={cn("px-3 py-1 text-sm", ROUTE_COLORS[finalRoute])}>
            {ROUTE_LABELS[finalRoute]}
          </Badge>
          <div className="text-right text-xs text-slate-500">
            Version
            <div>{priceChannel.model_version}</div>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-[1.2rem] border border-slate-200 bg-slate-50/80 p-3">
            <div className="text-xs uppercase tracking-wide text-slate-500">
              Price Band
            </div>
            <div className="mt-1 font-mono text-sm font-semibold">
              {currencyFormatter.format(priceChannel.price_low)} —{" "}
              {currencyFormatter.format(priceChannel.price_high)}
            </div>
          </div>
          <div className="rounded-[1.2rem] border border-sky-100 bg-[linear-gradient(180deg,rgba(233,245,255,0.95)_0%,rgba(255,255,255,0.98)_100%)] p-3">
            <div className="text-xs uppercase tracking-wide text-slate-500">
              Recommended
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-slate-950">
              {currencyFormatter.format(priceChannel.recommended_price)}
            </div>
          </div>
          <div className="rounded-[1.2rem] border border-slate-200 bg-slate-50/80 p-3">
            <div className="text-xs uppercase tracking-wide text-slate-500">
              Expected Margin
            </div>
            <div className="mt-1 font-mono text-lg font-semibold">
              {formatMargin(priceChannel)}
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">Sell-through</span>
              <span className="font-mono font-semibold">{sellThrough}%</span>
            </div>
            <Progress value={sellThrough} className="[&>div]:bg-emerald-600" />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-700">
                Model confidence
              </span>
              <span className="font-mono font-semibold">{confidence}%</span>
            </div>
            <Progress value={confidence} className="[&>div]:bg-sky-600" />
          </div>
        </div>

        <div className="rounded-[1.2rem] border border-slate-200 bg-slate-50/80 p-3 text-sm leading-6 text-slate-700">
          {routeExplanation}
        </div>

        <div className="rounded-[1.2rem] border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium uppercase tracking-wide text-slate-500">
            <span>Operator flow</span>
            {staffOverrideAllowed ? (
              <Badge className="bg-amber-100 text-amber-900">
                Sale-route change allowed
              </Badge>
            ) : (
              <Badge variant="outline">Default route lock</Badge>
            )}
          </div>
          {warnings.length > 0 ? (
            <div className="mt-3 space-y-2">
              {warnings.map((warning) => (
                <div
                  key={warning}
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-900"
                >
                  {warning}
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-sm text-slate-600">
              Reprocess, hold, and allowed sellable-route changes stay inside
              the default operator flow.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
