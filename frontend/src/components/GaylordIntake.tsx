import { useMemo, useState } from "react";
import { Plus, QrCode, SlidersHorizontal } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import {
  CATEGORY_LABELS,
  PICKUP_PRIORITY_THRESHOLDS,
  type CategoryCode,
  type Gaylord,
} from "@/types";
import { cn } from "@/lib/utils";

const CATEGORY_CODES: CategoryCode[] = ["B", "S", "C", "M", "L", "E"];

const CATEGORY_BADGE_COLORS: Record<CategoryCode, string> = {
  B: "bg-amber-100 text-amber-900",
  S: "bg-sky-100 text-sky-900",
  C: "bg-blue-100 text-blue-900",
  M: "bg-zinc-100 text-zinc-900",
  L: "bg-emerald-100 text-emerald-900",
  E: "bg-violet-100 text-violet-900",
  EXT: "bg-slate-100 text-slate-900",
};

type GaylordIntakeProps = {
  gaylords: Gaylord[];
  onCreateGaylord: (gaylord: Gaylord) => void | Promise<void>;
  onUpdateGaylordFullness: (
    gaylordId: string,
    fullnessPercent: number,
  ) => void | Promise<void>;
};

type NewGaylordForm = {
  rdcNumber: string;
  locationId: string;
  categoryCode: CategoryCode;
  dateOpened: string;
  fullnessPercent: number;
};

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function compactDate(date: string) {
  return date.replaceAll("-", "");
}

function getFullnessColor(fullness: number) {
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

function getStatusColor(status: Gaylord["status"]) {
  if (status === "open") return "bg-green-100 text-green-800";
  if (status === "full") return "bg-red-100 text-red-800";
  if (status === "processing") return "bg-blue-100 text-blue-800";
  if (status === "picked_up") return "bg-zinc-100 text-zinc-700";
  return "bg-gray-100 text-gray-800";
}

function getStatusBandColor(status: Gaylord["status"], fullness: number) {
  if (status === "full" || fullness > PICKUP_PRIORITY_THRESHOLDS.critical) {
    return "bg-red-600";
  }
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.high) return "bg-amber-500";
  if (fullness > PICKUP_PRIORITY_THRESHOLDS.medium) return "bg-yellow-500";
  if (status === "processing") return "bg-blue-600";
  return "bg-emerald-600";
}

function getDisplayQrPayload(payload: string) {
  return payload.replace(/^[A-Z]+-GAYLORD-/, "THRIFTCYCLE|CONTAINER|");
}

function getNextGaylordId(form: NewGaylordForm, gaylords: Gaylord[]) {
  // we derive the sequence from how many ids already share this date and category
  // prefix so each container gets a stable readable id without a server counter.
  const prefix = `GL-${compactDate(form.dateOpened)}-${form.rdcNumber}-${form.categoryCode}`;
  const sequence =
    gaylords.filter((gaylord) => gaylord.gaylord_id.startsWith(prefix)).length +
    1;

  return `${prefix}-${String(sequence).padStart(3, "0")}`;
}

function GaylordCard({
  gaylord,
  onUpdateFullness,
}: {
  gaylord: Gaylord;
  onUpdateFullness: (fullnessPercent: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draftFullness, setDraftFullness] = useState(gaylord.fullness_percent);

  function saveFullness() {
    void onUpdateFullness(draftFullness);
    setOpen(false);
  }

  return (
    <Card className="overflow-hidden rounded-[1.75rem] border-slate-200/90 bg-white/95 py-0 shadow-[0_18px_44px_-30px_rgba(15,38,66,0.34)]">
      <div
        className={cn(
          "flex items-center justify-between px-5 py-2 text-xs font-semibold uppercase tracking-wide text-white",
          getStatusBandColor(gaylord.status, gaylord.fullness_percent),
        )}
      >
        <span>Printable status band</span>
        <span>{gaylord.status.replaceAll("_", " ")}</span>
      </div>
      <CardHeader className="gap-2 px-5 pt-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardDescription>ThriftCycle container ID</CardDescription>
            <CardTitle className="mt-1 font-mono text-base">
              {gaylord.gaylord_id}
            </CardTitle>
            <CardDescription>
              {gaylord.location_id} | RDC {gaylord.rdc_number}
            </CardDescription>
          </div>
          <Badge className={cn(CATEGORY_BADGE_COLORS[gaylord.category_code])}>
            {gaylord.category_code} - {gaylord.category_label}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 px-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-zinc-700">Fullness</span>
            <span className="font-mono font-semibold">
              {gaylord.fullness_percent}%
            </span>
          </div>
          <Progress
            value={gaylord.fullness_percent}
            className={cn(
              "h-2.5 bg-zinc-200",
              getFullnessColor(gaylord.fullness_percent),
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-xs uppercase tracking-wide text-zinc-500">
              Status
            </div>
            <Badge className={cn("mt-1 capitalize", getStatusColor(gaylord.status))}>
              {gaylord.status.replaceAll("_", " ")}
            </Badge>
          </div>
          <div>
            <div className="text-xs uppercase tracking-wide text-zinc-500">
              Date Opened
            </div>
            <div className="mt-1 font-mono text-zinc-900">
              {gaylord.date_opened}
            </div>
          </div>
        </div>

        <div className="rounded-[1.2rem] border border-dashed border-slate-300 bg-slate-50/85 p-3">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-zinc-500">
            <QrCode className="size-4" />
            Demo QR payload
          </div>
          <div className="mt-2 break-all font-mono text-xs text-zinc-700">
            {getDisplayQrPayload(gaylord.qr_payload)}
          </div>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button
              variant="outline"
              className="w-full"
              onClick={() => setDraftFullness(gaylord.fullness_percent)}
            >
              <SlidersHorizontal className="size-4" />
              Update Fullness
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Update Fullness</DialogTitle>
              <DialogDescription>{gaylord.gaylord_id}</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">Current estimate</span>
                <span className="font-mono text-lg font-semibold">
                  {draftFullness}%
                </span>
              </div>
              <Slider
                min={0}
                max={100}
                step={1}
                value={[draftFullness]}
                onValueChange={(value) => setDraftFullness(value[0] ?? 0)}
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button onClick={saveFullness}>Save Fullness</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

export default function GaylordIntake({
  gaylords,
  onCreateGaylord,
  onUpdateGaylordFullness,
}: GaylordIntakeProps) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<NewGaylordForm>({
    rdcNumber: "014",
    locationId: "GGW-DC-01",
    categoryCode: "C",
    dateOpened: todayISO(),
    fullnessPercent: 0,
  });

  // we sort by fullness descending so the containers closest to pickup float to
  // the top of the floor view.
  const openGaylords = useMemo(
    () =>
      [...gaylords].sort(
        (a, b) => b.fullness_percent - a.fullness_percent,
      ),
    [gaylords],
  );

  function createGaylord() {
    const gaylordId = getNextGaylordId(form, gaylords);
    const newGaylord: Gaylord = {
      gaylord_id: gaylordId,
      rdc_number: form.rdcNumber,
      location_id: form.locationId,
      category_code: form.categoryCode,
      category_label: CATEGORY_LABELS[form.categoryCode],
      date_opened: form.dateOpened,
      fullness_percent: form.fullnessPercent,
      status: form.fullnessPercent >= 100 ? "full" : "open",
      qr_payload: `THRIFTCYCLE|CONTAINER|${gaylordId}|DEMO_QR`,
    };

    void onCreateGaylord(newGaylord);
    setOpen(false);
    setForm((current) => ({ ...current, fullnessPercent: 0 }));
  }

  const averageFullness =
    openGaylords.length > 0
      ? Math.round(
          openGaylords.reduce(
            (sum, gaylord) => sum + gaylord.fullness_percent,
            0,
          ) / openGaylords.length,
        )
      : 0;

  return (
    <main className="min-h-screen bg-transparent px-6 py-5">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="overflow-hidden rounded-[1.95rem] border border-white/80 bg-white/92 p-5 shadow-[0_20px_55px_-34px_rgba(15,38,66,0.34)]">
          <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
            <div className="max-w-3xl">
              <Badge
                variant="outline"
                className="bg-sky-50 text-sky-800 shadow-none"
              >
                Container readiness
              </Badge>
              <h1 className="mt-3 text-3xl font-semibold text-slate-950">
                ThriftCycle Container Intake
              </h1>
              <p className="mt-2 text-sm leading-6 text-slate-600 md:text-base">
                Create label-ready container records and update fullness before
                the 4 PM pickup report. The flow remains the same, with clearer
                capacity cues and stronger printable-surface framing.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Open containers
                </div>
                <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                  {openGaylords.length}
                </div>
              </div>
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Average fullness
                </div>
                <div className="mt-2 text-3xl font-semibold tabular-nums text-slate-950">
                  {averageFullness}%
                </div>
              </div>
              <div className="rounded-[1.35rem] border border-slate-200 bg-slate-50/80 px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                  Location
                </div>
                <div className="mt-2 text-base font-semibold text-slate-950">
                  GGW-DC-01
                </div>
                <div className="text-sm text-slate-600">RDC 014</div>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)] text-white hover:bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)]">
                <Plus className="size-4" />
                New Container
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-xl">
              <DialogHeader>
                <DialogTitle>New Container</DialogTitle>
                <DialogDescription>
                  Generate a ThriftCycle container ID, demo QR payload, and
                  starting fullness estimate without claiming live POS internals.
                </DialogDescription>
              </DialogHeader>

              <div className="grid gap-4 py-2">
                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>RDC Number</span>
                    <input
                      value={form.rdcNumber}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          rdcNumber: event.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
                    />
                  </label>
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>Location</span>
                    <input
                      value={form.locationId}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          locationId: event.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="text-sm font-medium">Category Code</div>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {CATEGORY_CODES.map((code) => (
                      <Button
                        key={code}
                        type="button"
                        variant={
                          form.categoryCode === code ? "default" : "outline"
                        }
                        className={cn(
                          "h-auto flex-col gap-1 py-3",
                          form.categoryCode === code &&
                            "bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)] text-white hover:bg-[linear-gradient(135deg,#0d62df_0%,#2e8cf2_100%)]",
                        )}
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            categoryCode: code,
                          }))
                        }
                      >
                        <span className="font-mono text-base">{code}</span>
                        <span className="text-[10px]">
                          {CATEGORY_LABELS[code]}
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="space-y-1.5 text-sm font-medium">
                    <span>Date Opened</span>
                    <input
                      type="date"
                      value={form.dateOpened}
                      onChange={(event) =>
                        setForm((current) => ({
                          ...current,
                          dateOpened: event.target.value,
                        }))
                      }
                      className="h-10 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
                    />
                  </label>
                  <div className="space-y-1.5 text-sm font-medium">
                    <span>Initial Fullness</span>
                    <div className="flex h-10 items-center justify-end rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-lg">
                      {form.fullnessPercent}%
                    </div>
                  </div>
                </div>

                <Slider
                  min={0}
                  max={100}
                  step={1}
                  value={[form.fullnessPercent]}
                  onValueChange={(value) =>
                    setForm((current) => ({
                      ...current,
                      fullnessPercent: value[0] ?? 0,
                    }))
                  }
                />
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={createGaylord}>Create Container</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {openGaylords.map((gaylord) => (
            <GaylordCard
              key={gaylord.gaylord_id}
              gaylord={gaylord}
              onUpdateFullness={(fullnessPercent) =>
                onUpdateGaylordFullness(gaylord.gaylord_id, fullnessPercent)
              }
            />
          ))}
        </div>
      </div>
    </main>
  );
}
