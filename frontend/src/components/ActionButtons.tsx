import { useMemo, useState } from "react";
import { Check, Flag, RotateCcw, Route as RouteIcon, Tag } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ROUTE_LABELS,
  STAFF_OVERRIDE_REASON_LABELS,
  type Route,
  type StaffOverrideReasonCode,
} from "@/types";

type ActionButtonsProps = {
  currentRoute: Route;
  accepted: boolean;
  canChangeSaleRoute: boolean;
  onAcceptDefault: () => void;
  onSubmitOverride: (
    overrideRoute: Route,
    reason: StaffOverrideReasonCode,
  ) => void;
};

type DialogMode = "reprocess" | "hold" | "sale_route" | null;

const REPROCESS_REASON_OPTIONS: StaffOverrideReasonCode[] = [
  "missing_tag_or_info",
  "condition_mismatch",
  "manager_direction",
];

const HOLD_REASON_OPTIONS: StaffOverrideReasonCode[] = [
  "safety_or_damage_check",
  "high_value_or_authenticity",
  "manager_direction",
];

const SALE_ROUTE_REASON_OPTIONS: StaffOverrideReasonCode[] = [
  "condition_mismatch",
  "merchandising_judgment",
  "high_value_or_authenticity",
  "manager_direction",
];

function getSaleRouteOptions(currentRoute: Route): Route[] {
  switch (currentRoute) {
    case "ecommerce_candidate":
      return ["sales_floor", "outlet"];
    case "sales_floor":
      return ["outlet"];
    case "outlet":
      return ["sales_floor"];
    default:
      return [];
  }
}

export function ActionButtons({
  currentRoute,
  accepted,
  canChangeSaleRoute,
  onAcceptDefault,
  onSubmitOverride,
}: ActionButtonsProps) {
  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const [selectedReason, setSelectedReason] = useState<
    StaffOverrideReasonCode | ""
  >("");
  const saleRouteOptions = useMemo(
    () => getSaleRouteOptions(currentRoute),
    [currentRoute],
  );
  const [selectedSaleRoute, setSelectedSaleRoute] = useState<Route>(
    saleRouteOptions[0] ?? currentRoute,
  );

  function openDialog(mode: Exclude<DialogMode, null>) {
    setDialogMode(mode);
    setSelectedReason("");
    if (mode === "sale_route") {
      setSelectedSaleRoute(saleRouteOptions[0] ?? currentRoute);
    }
  }

  function closeDialog() {
    setDialogMode(null);
    setSelectedReason("");
  }

  function confirmOverride() {
    if (!selectedReason || !dialogMode) {
      return;
    }

    const overrideRoute =
      dialogMode === "reprocess"
        ? "reprocess"
        : dialogMode === "hold"
          ? "special_handling"
          : selectedSaleRoute;

    onSubmitOverride(overrideRoute, selectedReason);
    closeDialog();
  }

  const dialogConfig =
    dialogMode === "reprocess"
      ? {
          title: "Send to Reprocess",
          description:
            "Use this when the item needs tag or information recapture before it can stay in the normal sellable flow.",
          confirmLabel: "Send to Reprocess",
          reasons: REPROCESS_REASON_OPTIONS,
        }
      : dialogMode === "hold"
        ? {
            title: "Hold for Review",
            description:
              "Escalate this item into special handling for supervisor review.",
            confirmLabel: "Hold for Review",
            reasons: HOLD_REASON_OPTIONS,
          }
        : dialogMode === "sale_route"
          ? {
              title: "Change Sale Route",
              description:
                "Switch only between the allowed sellable routes for this item. A reason code is required.",
              confirmLabel: "Apply Route Change",
              reasons: SALE_ROUTE_REASON_OPTIONS,
            }
          : null;

  return (
    <Card className="overflow-hidden rounded-[1.7rem] border-sky-100/80 bg-white/95 py-4">
      <CardHeader className="px-5 pb-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">Station Actions</CardTitle>
          <Badge variant="outline" className="bg-slate-50">
            Operator flow
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 px-5">
        <Button
          className="h-11 w-full bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)] text-white hover:bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)]"
          onClick={onAcceptDefault}
          disabled={accepted}
        >
          {accepted ? (
            <>
              <Check className="size-4" />
              Tagged
            </>
          ) : (
            <>
              <Tag className="size-4" />
              Accept & Tag
            </>
          )}
        </Button>

        {canChangeSaleRoute && (
          <Button
            variant="outline"
            className="h-10 w-full justify-start border-slate-200"
            onClick={() => openDialog("reprocess")}
            disabled={accepted}
          >
            <RotateCcw className="size-4" />
            Send to Reprocess
          </Button>
        )}

        {currentRoute !== "special_handling" && (
          <Button
            variant="outline"
            className="h-10 w-full justify-start border-rose-200 text-rose-800 hover:bg-rose-50 hover:text-rose-900"
            onClick={() => openDialog("hold")}
            disabled={accepted}
          >
            <Flag className="size-4" />
            Hold for Review
          </Button>
        )}

        {canChangeSaleRoute && saleRouteOptions.length > 0 && (
          <Button
            variant="secondary"
            className="h-10 w-full justify-start"
            onClick={() => openDialog("sale_route")}
            disabled={accepted}
          >
            <RouteIcon className="size-4" />
            Change sale route
          </Button>
        )}

        <div className="rounded-[1.2rem] border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs leading-5 text-slate-600">
          Route changes are limited to the default operator flow and always
          require a reason code before submit.
        </div>
      </CardContent>

      <Dialog open={dialogMode !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          {dialogConfig && (
            <>
              <DialogHeader>
                <DialogTitle>{dialogConfig.title}</DialogTitle>
                <DialogDescription>{dialogConfig.description}</DialogDescription>
              </DialogHeader>

              {dialogMode === "sale_route" && (
                <div className="space-y-2">
                  <div className="text-sm font-medium text-zinc-700">
                    New sale route
                  </div>
                  <Select
                    value={selectedSaleRoute}
                    onValueChange={(value) => setSelectedSaleRoute(value as Route)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {saleRouteOptions.map((route) => (
                        <SelectItem key={route} value={route}>
                          {ROUTE_LABELS[route]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-sm font-medium text-zinc-700">
                  Reason code
                </div>
                <Select
                  value={selectedReason}
                  onValueChange={(value) =>
                    setSelectedReason(value as StaffOverrideReasonCode)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a reason" />
                  </SelectTrigger>
                  <SelectContent>
                    {dialogConfig.reasons.map((reason) => (
                      <SelectItem key={reason} value={reason}>
                        {STAFF_OVERRIDE_REASON_LABELS[reason]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={closeDialog}>
                  Cancel
                </Button>
                <Button onClick={confirmOverride} disabled={!selectedReason}>
                  {dialogConfig.confirmLabel}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
