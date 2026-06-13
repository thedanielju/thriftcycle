import {
  Cell,
  Label,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CATEGORY_LABELS,
  type CategoryBreakdown,
  type CategoryCode,
} from "@/types";

interface CategoryBreakdownChartProps {
  data: CategoryBreakdown;
}

const categoryHexColors: Record<CategoryCode, string> = {
  B: "#d97706",
  S: "#0284c7",
  C: "#059669",
  M: "#7c3aed",
  L: "#db2777",
  E: "#0891b2",
  EXT: "#475569",
};

function isCategoryCode(value: string): value is CategoryCode {
  return value in CATEGORY_LABELS;
}

export function CategoryBreakdownChart({ data }: CategoryBreakdownChartProps) {
  const chartData = Object.entries(data).map(([code, count]) => ({
    code,
    name: isCategoryCode(code) ? `${code} — ${CATEGORY_LABELS[code]}` : code,
    count,
    color: isCategoryCode(code) ? categoryHexColors[code] : "#64748b",
  }));
  const totalCount = chartData.reduce((sum, item) => sum + item.count, 0);

  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-sky-100/80 bg-white/94">
      <CardHeader className="pb-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Category Mix</CardTitle>
            <CardDescription>Intake categories processed today</CardDescription>
          </div>
          <div className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700">
            {totalCount} total items
          </div>
        </div>
      </CardHeader>
      <CardContent className="h-80 pb-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="count"
              nameKey="name"
              innerRadius={54}
              outerRadius={88}
              paddingAngle={3}
              labelLine={false}
              stroke="#ffffff"
              strokeWidth={4}
            >
              {chartData.map((entry) => (
                <Cell key={entry.code} fill={entry.color} />
              ))}
              <Label
                content={({ viewBox }) => {
                  if (!viewBox || !("cx" in viewBox) || !("cy" in viewBox)) {
                    return null;
                  }

                  return (
                    <text
                      x={viewBox.cx}
                      y={viewBox.cy}
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      <tspan
                        x={viewBox.cx}
                        y={viewBox.cy - 4}
                        className="fill-slate-950 text-[22px] font-semibold"
                      >
                        {totalCount}
                      </tspan>
                      <tspan
                        x={viewBox.cx}
                        y={viewBox.cy + 16}
                        className="fill-slate-500 text-[11px] font-semibold uppercase tracking-[0.08em]"
                      >
                        processed
                      </tspan>
                    </text>
                  );
                }}
              />
            </Pie>
            <Tooltip
              contentStyle={{
                borderRadius: "16px",
                border: "1px solid rgba(186, 230, 253, 0.9)",
                boxShadow: "0 14px 30px -18px rgba(15, 38, 66, 0.35)",
              }}
            />
            <Legend
              iconType="circle"
              formatter={(value) => (
                <span className="text-xs font-medium text-slate-600">
                  {value}
                </span>
              )}
            />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}
