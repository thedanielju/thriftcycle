import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROUTE_LABELS, type Route, type RouteBreakdown } from "@/types";

interface RouteBreakdownChartProps {
  data: RouteBreakdown;
}

const routeHexColors: Record<Route, string> = {
  sales_floor: "#16a34a",
  ecommerce_candidate: "#2563eb",
  outlet: "#ca8a04",
  textile_salvage: "#ea580c",
  book_salvage: "#d97706",
  electronics_recycling: "#7c3aed",
  plastic_film_recycling: "#0d9488",
  glass_recycling: "#0891b2",
  rigid_plastic_recycling: "#4f46e5",
  paper_recycling: "#65a30d",
  trash: "#dc2626",
  reprocess: "#64748b",
  special_handling: "#b91c1c",
};

const routeByLabel = Object.fromEntries(
  Object.entries(ROUTE_LABELS).map(([route, label]) => [label, route]),
) as Record<string, Route>;

function isRoute(value: string): value is Route {
  return value in ROUTE_LABELS;
}

export function RouteBreakdownChart({ data }: RouteBreakdownChartProps) {
  const chartData = Object.entries(data)
    .map(([name, count]) => {
      const route = isRoute(name) ? name : routeByLabel[name];
      return {
        name: route ? ROUTE_LABELS[route] : name,
        count,
        route,
      };
    })
    .sort((a, b) => b.count - a.count);
  const topRoute = chartData[0];

  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-sky-100/80 bg-white/94">
      <CardHeader className="pb-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Route Breakdown</CardTitle>
            <CardDescription>Final routing decisions today</CardDescription>
          </div>
          {topRoute && (
            <div className="rounded-full border border-sky-100 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900">
              Top route: {topRoute.name}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="h-80 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            layout="vertical"
            margin={{ left: 6, right: 28, top: 8, bottom: 8 }}
            barCategoryGap={10}
          >
            <CartesianGrid
              stroke="rgba(148, 163, 184, 0.24)"
              strokeDasharray="2 6"
              horizontal={false}
            />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fill: "#64748b", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={132}
              tick={{ fill: "#475569", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgba(14, 165, 233, 0.08)" }}
              contentStyle={{
                borderRadius: "16px",
                border: "1px solid rgba(186, 230, 253, 0.9)",
                boxShadow: "0 14px 30px -18px rgba(15, 38, 66, 0.35)",
              }}
            />
            <Bar dataKey="count" radius={[0, 10, 10, 0]} barSize={18}>
              {chartData.map((entry) => (
                <Cell
                  key={entry.name}
                  fill={
                    entry.route ? routeHexColors[entry.route] : "var(--chart-3)"
                  }
                />
              ))}
              <LabelList
                dataKey="count"
                position="right"
                className="fill-slate-700 text-xs font-semibold"
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
