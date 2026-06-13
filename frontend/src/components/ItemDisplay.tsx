import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { DemoItem } from "@/types";
import { cn } from "@/lib/utils";

type ItemDisplayProps = {
  items: DemoItem[];
  currentItem: DemoItem;
  currentIndex: number;
  processedImageIds: Set<string>;
  onSelectItem: (index: number) => void;
};

export function ItemDisplay({
  items,
  currentItem,
  currentIndex,
  processedImageIds,
  onSelectItem,
}: ItemDisplayProps) {
  const sourceType = currentItem.source_type ?? "demo";

  return (
    <Card className="overflow-hidden rounded-[1.8rem] border-sky-100/90 bg-white/95 py-4">
      <CardContent className="space-y-4 px-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
              Current item
            </div>
            <div className="mt-1 text-lg font-semibold text-slate-950">
              {currentItem.fine_class}
            </div>
          </div>
          <Badge variant="outline" className="bg-slate-50">
            Item {String(currentIndex + 1).padStart(2, "0")} of {items.length}
          </Badge>
        </div>

        <div className="overflow-hidden rounded-[1.5rem] border border-slate-200 bg-[linear-gradient(180deg,rgba(241,245,249,0.9)_0%,rgba(255,255,255,1)_100%)] p-2">
          <img
            src={currentItem.image_url}
            alt={currentItem.fine_class}
            className="aspect-square w-full rounded-[1.1rem] object-cover"
          />
        </div>

        <div className="grid grid-cols-4 gap-2 sm:grid-cols-5">
          {items.map((item, index) => {
            const processed = processedImageIds.has(item.image_id);
            return (
              <Button
                key={item.image_id}
                type="button"
                variant="outline"
                className={cn(
                  "relative h-auto overflow-hidden rounded-xl border border-slate-200 bg-white p-0 shadow-none",
                  index === currentIndex &&
                    "border-sky-300 ring-2 ring-sky-200 ring-offset-2 ring-offset-white",
                  processed && "opacity-60",
                )}
                onClick={() => onSelectItem(index)}
              >
                <img
                  src={item.image_url}
                  alt={item.fine_class}
                  className="aspect-square w-full object-cover"
                />
                <span className="absolute left-1.5 top-1.5 rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-zinc-900 shadow-sm">
                  {String(index + 1).padStart(2, "0")}
                </span>
                {(item.source_type ?? "demo") === "capture" && (
                  <span className="absolute bottom-1.5 right-1.5 rounded-md bg-sky-500/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm">
                    Live
                  </span>
                )}
              </Button>
            );
          })}
        </div>

        <div className="space-y-3 rounded-[1.35rem] border border-slate-200 bg-slate-50/85 p-4">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="outline" className="font-mono">
              {currentItem.image_id}
            </Badge>
            <Badge
              className={
                sourceType === "capture"
                  ? "bg-sky-600 text-white"
                  : "border border-sky-200 bg-sky-50 text-sky-900"
              }
            >
              {sourceType === "capture"
                ? "iPhone Capture"
                : currentItem.brand_signal || "No Brand Signal"}
            </Badge>
          </div>
          <p className="text-sm leading-6 text-slate-700">
            {currentItem.staff_note ||
              (sourceType === "capture"
                ? "Remote image captured from the iPhone companion."
                : "No staff note.")}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
