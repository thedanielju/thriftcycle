import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  CATEGORY_LABELS,
  ECOMMERCE_HANDOFF_STATUS_LABELS,
  ROUTE_COLORS,
  ROUTE_LABELS,
  type ProcessedItem,
} from "@/types";

interface RecentItemsTableProps {
  items: ProcessedItem[];
}

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

export function RecentItemsTable({ items }: RecentItemsTableProps) {
  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-slate-200/80 bg-white/95">
      <CardHeader className="pb-1">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle>Recent Items</CardTitle>
            <p className="mt-1 text-sm text-slate-500">
              Latest accepted items, routing outcomes, and operator attribution.
            </p>
          </div>
          <Badge variant="outline" className="bg-slate-50">
            {items.length} captured
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <Table className="min-w-[860px]">
          <TableHeader>
            <TableRow>
              <TableHead>Item</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Condition</TableHead>
              <TableHead>Route</TableHead>
              <TableHead>E-Commerce</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead>Operator</TableHead>
              <TableHead>Time</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const route = item.final_route ?? item.rules_result.final_route;
              const ecommerceHandoff = item.ecommerce_handoff;

              return (
                <TableRow key={item.item_id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <img
                        src={item.demo_item.image_url}
                        alt={item.demo_item.fine_class}
                        className="h-11 w-11 rounded-xl border border-slate-200 object-cover shadow-sm"
                      />
                      <div>
                        <p className="font-medium text-slate-950">
                          {item.demo_item.fine_class}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {item.item_id}
                        </p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {CATEGORY_LABELS[item.intake.category_code]}
                  </TableCell>
                  <TableCell className="capitalize">
                    {item.intake.condition.replace("_", " ")}
                  </TableCell>
                  <TableCell>
                    <Badge className={ROUTE_COLORS[route]}>
                      {ROUTE_LABELS[route]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {ecommerceHandoff ? (
                      <Badge variant="outline">
                        {ECOMMERCE_HANDOFF_STATUS_LABELS[ecommerceHandoff.status]}
                      </Badge>
                    ) : (
                      <span className="text-sm text-muted-foreground">None</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {currencyFormatter.format(
                      item.price_channel.recommended_price,
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="text-sm font-medium">
                      {item.accepted_by ?? "Unattributed"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {item.station_id ?? "No station"}
                    </div>
                  </TableCell>
                  <TableCell>
                    {timeFormatter.format(new Date(item.timestamp))}
                  </TableCell>
                </TableRow>
              );
            })}
            {items.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="py-8 text-center text-muted-foreground"
                >
                  No items processed yet today.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
