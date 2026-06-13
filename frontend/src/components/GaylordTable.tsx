import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PICKUP_PRIORITY_THRESHOLDS,
  type CategoryCode,
  type Gaylord,
} from "@/types";

interface GaylordTableProps {
  gaylords: Gaylord[];
}

const categoryClasses: Record<CategoryCode, string> = {
  B: "bg-amber-100 text-amber-900",
  S: "bg-sky-100 text-sky-900",
  C: "bg-emerald-100 text-emerald-900",
  M: "bg-violet-100 text-violet-900",
  L: "bg-pink-100 text-pink-900",
  E: "bg-cyan-100 text-cyan-900",
  EXT: "bg-slate-100 text-slate-900",
};

function fullnessTone(fullness: number) {
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.critical) return "text-red-700";
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.high) return "text-amber-700";
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.medium) return "text-yellow-700";
  return "text-foreground";
}

function fullnessProgressClass(fullness: number) {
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

function statusBandClass(fullness: number) {
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.critical) return "bg-red-600";
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.high) return "bg-amber-500";
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.medium) return "bg-yellow-500";
  return "bg-emerald-600";
}

export function GaylordTable({ gaylords }: GaylordTableProps) {
  const sortedGaylords = gaylords
    .filter((gaylord) => gaylord.status === "open")
    .sort(
    (a, b) => b.fullness_percent - a.fullness_percent,
  );

  const nearCapacityCount = sortedGaylords.filter(
    (gaylord) => gaylord.fullness_percent >= PICKUP_PRIORITY_THRESHOLDS.high,
  ).length;

  return (
    <Card className="overflow-hidden rounded-[1.8rem] border-slate-200/80 bg-white/95">
      <CardHeader className="pb-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Open Containers</CardTitle>
            <CardDescription>
              ThriftCycle container IDs with printable status-band cues
            </CardDescription>
          </div>
          <Badge variant="outline" className="bg-slate-50">
            {nearCapacityCount} nearing pickup
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <Table className="min-w-[720px]">
          <TableHeader>
            <TableRow>
              <TableHead>ThriftCycle Container ID</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>RDC</TableHead>
              <TableHead>Opened</TableHead>
              <TableHead className="min-w-36">Fullness</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedGaylords.map((gaylord) => (
              <TableRow key={gaylord.gaylord_id}>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-8 w-1.5 rounded-sm ${statusBandClass(gaylord.fullness_percent)}`}
                      aria-label="Printable status band"
                    />
                    <span className="font-mono text-xs">
                      {gaylord.gaylord_id}
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge className={categoryClasses[gaylord.category_code]}>
                    {gaylord.category_label}
                  </Badge>
                </TableCell>
                <TableCell>{gaylord.rdc_number}</TableCell>
                <TableCell>{gaylord.date_opened}</TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <Progress
                      value={gaylord.fullness_percent}
                      className={fullnessProgressClass(gaylord.fullness_percent)}
                    />
                    <span
                      className={`w-10 text-right font-medium tabular-nums ${fullnessTone(gaylord.fullness_percent)}`}
                    >
                      {gaylord.fullness_percent}%
                    </span>
                  </div>
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className="capitalize">
                    {gaylord.status.replace("_", " ")}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
            {sortedGaylords.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="py-8 text-center text-muted-foreground"
                >
                  No open containers.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
