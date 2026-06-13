import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  ROUTE_COLORS,
  ROUTE_LABELS,
  TAG_COLOR_HEX,
  type Tag,
} from "@/types";
import { cn } from "@/lib/utils";

type TagPreviewProps = {
  tag: Tag;
};

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

export function TagPreview({ tag }: TagPreviewProps) {
  const tagColorName = tag.tag_color.toUpperCase();

  return (
    <Card className="overflow-hidden rounded-[1.9rem] border-sky-100/80 bg-[linear-gradient(180deg,rgba(236,246,255,0.7)_0%,rgba(255,255,255,0.98)_100%)] py-0 shadow-[0_20px_50px_-30px_rgba(15,38,66,0.35)]">
      <CardContent className="p-0">
        <div className="overflow-hidden rounded-[1.9rem] border border-white/80 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/85 px-5 py-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Tag preview
              </div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-950">
                {tag.tag_id}
              </div>
            </div>
            <Badge className={cn("px-3 py-1", ROUTE_COLORS[tag.route])}>
              {ROUTE_LABELS[tag.route]}
            </Badge>
          </div>

          <div
            className="px-5 py-5 text-center text-white"
            style={{ backgroundColor: TAG_COLOR_HEX[tag.tag_color] }}
          >
            <div className="text-xs font-semibold uppercase tracking-[0.24em]">
              Goodwill-style color tag
            </div>
            <div className="mt-2 text-3xl font-black tracking-wide">
              {tagColorName}
            </div>
          </div>

          <div className="px-5 py-6 text-center">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Price
            </div>
            <div className="mt-1 font-mono text-6xl font-black leading-none text-slate-950">
              {currencyFormatter.format(tag.price)}
            </div>
          </div>

          <div className="mx-5 border-y border-slate-200 py-4">
            <dl className="grid gap-3 text-sm sm:grid-cols-3">
              <div className="rounded-xl bg-slate-50/90 px-3 py-2">
                <dt className="font-medium text-slate-500">Production date</dt>
                <dd className="font-mono font-semibold">{tag.production_date}</dd>
              </div>
              <div className="rounded-xl bg-slate-50/90 px-3 py-2">
                <dt className="font-medium text-slate-500">Markdown date</dt>
                <dd className="font-mono font-semibold">{tag.markdown_date}</dd>
              </div>
              <div className="rounded-xl bg-slate-50/90 px-3 py-2">
                <dt className="font-medium text-slate-500">Pull date</dt>
                <dd className="font-mono font-semibold">{tag.pull_date}</dd>
              </div>
            </dl>
          </div>

          <div className="px-5 py-5">
            <div className="rounded-[1.3rem] border border-slate-200 bg-slate-50/85 p-4">
              <div className="h-16 rounded-xl border border-slate-300 bg-[repeating-linear-gradient(90deg,#111_0px,#111_2px,#fff_2px,#fff_5px,#111_5px,#111_8px,#fff_8px,#fff_12px)]" />
            </div>
            <div className="mt-2 break-all text-center font-mono text-xs text-slate-700">
              {tag.barcode_payload}
            </div>
            <div className="mt-4 grid gap-2 text-xs text-slate-500 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/85 px-3 py-2">
                Location: <span className="font-mono text-slate-700">{tag.location_id}</span>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/85 px-3 py-2">
                Sticker-ready preview for operator confirmation
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
