import { useEffect, useState } from "react";

import * as QRCode from "qrcode";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { CaptureSession } from "@/types";

type RemoteCapturePanelProps = {
  session: CaptureSession | null;
  latestImageUrl?: string | null;
  error?: string | null;
  unavailableReason?: string | null;
};

function formatTimestamp(timestamp?: string | null) {
  if (!timestamp) {
    return "Waiting for phone";
  }

  try {
    return new Date(timestamp).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return timestamp;
  }
}

export function RemoteCapturePanel({
  session,
  latestImageUrl,
  error,
  unavailableReason,
}: RemoteCapturePanelProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );

  useEffect(() => {
    let cancelled = false;
    const connectUrl = session?.connect_url ?? "";

    Promise.resolve(
      connectUrl
        ? QRCode.toDataURL(connectUrl, {
            margin: 1,
            width: 220,
            color: {
              dark: "#111827",
              light: "#f8fafc",
            },
          })
        : "",
    )
      .then((value) => {
        if (!cancelled) {
          setQrDataUrl(value);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl("");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [session?.connect_url]);

  async function copyConnectLink() {
    if (!session?.connect_url) {
      return;
    }

    try {
      await navigator.clipboard.writeText(session.connect_url);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 1200);
    } catch {
      setCopyState("error");
      window.setTimeout(() => setCopyState("idle"), 1600);
    }
  }

  const statusLabel = session
    ? session.status === "connected"
      ? "Phone Connected"
      : session.status === "expired"
        ? "Session Expired"
        : "Ready To Scan"
    : unavailableReason
      ? "Unavailable"
      : "Starting";

  const statusClassName = session
    ? session.status === "connected"
      ? "bg-emerald-500 text-white"
      : session.status === "expired"
        ? "bg-red-200 text-red-950"
        : "bg-sky-100 text-sky-950"
    : unavailableReason
      ? "bg-zinc-200 text-zinc-800"
      : "bg-amber-100 text-amber-950";

  return (
    <Card className="overflow-hidden rounded-2xl border-zinc-200 bg-white shadow-sm">
      <CardContent className="p-0">
        <div className="grid gap-0 xl:grid-cols-[1.25fr_0.95fr]">
          <div className="relative overflow-hidden border-b border-zinc-200 bg-[radial-gradient(circle_at_top_left,_rgba(56,189,248,0.28),_transparent_34%),linear-gradient(135deg,_#0f172a,_#1f2937_62%,_#111827)] p-5 text-white xl:border-b-0 xl:border-r">
            <div className="absolute inset-0 bg-[linear-gradient(120deg,transparent,rgba(255,255,255,0.08),transparent)] opacity-70" />
            <div className="relative space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium uppercase tracking-[0.32em] text-sky-200">
                    iPhone Beam
                  </div>
                  <div className="mt-1 text-2xl font-semibold tracking-tight">
                    Scan once, shoot live
                  </div>
                </div>
                <Badge className={statusClassName}>{statusLabel}</Badge>
              </div>

              <p className="max-w-xl text-sm leading-6 text-slate-200">
                Open the companion on the phone, enable live beam if you want a
                rolling preview, then tap the shutter. New stills appear in the
                station immediately and can run through intake like any other
                item.
              </p>

              <div className="flex flex-wrap items-start gap-4">
                <div className="rounded-[1.35rem] border border-white/20 bg-white/95 p-3 shadow-lg">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt="QR code for iPhone capture companion"
                      className="h-36 w-36 rounded-xl"
                    />
                  ) : (
                    <div className="flex h-36 w-36 items-center justify-center rounded-xl bg-slate-100 text-center text-xs text-slate-500">
                      QR loading
                    </div>
                  )}
                </div>

                <div className="min-w-[220px] flex-1 space-y-3">
                  <div className="rounded-2xl border border-white/15 bg-white/8 p-4 backdrop-blur-sm">
                    <div className="text-xs font-medium uppercase tracking-[0.24em] text-sky-200">
                      Session
                    </div>
                    <div className="mt-2 font-mono text-sm text-white/90">
                      {session?.session_id ?? "Creating capture session"}
                    </div>
                    <div className="mt-2 text-sm text-slate-200">
                      Last phone activity:{" "}
                      {formatTimestamp(
                        session?.last_seen_at ??
                          session?.connected_at ??
                          session?.created_at,
                      )}
                    </div>
                    {session?.device_label && (
                      <div className="mt-1 text-sm text-slate-300">
                        Device: {session.device_label}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="secondary"
                      className="border-white/20 bg-white text-zinc-950 hover:bg-slate-100"
                      onClick={() => void copyConnectLink()}
                      disabled={!session?.connect_url}
                    >
                      {copyState === "copied"
                        ? "Link copied"
                        : copyState === "error"
                          ? "Copy failed"
                          : "Copy phone link"}
                    </Button>
                    <Badge className="bg-white/12 px-3 py-2 text-slate-100">
                      {session?.recent_captures.length ?? 0} recent stills
                    </Badge>
                  </div>

                  {(error || unavailableReason) && (
                    <div className="rounded-xl border border-red-200/40 bg-red-500/12 px-3 py-2 text-sm text-red-100">
                      {error ?? unavailableReason}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium uppercase tracking-[0.24em] text-zinc-500">
                  Live Monitor
                </div>
                <div className="mt-1 text-lg font-semibold text-zinc-950">
                  Latest phone frame
                </div>
              </div>
              <Badge variant="outline">
                {session?.latest_capture
                  ? "Shutter ready"
                  : session?.latest_preview
                    ? "Live beam active"
                    : "No frames yet"}
              </Badge>
            </div>

            <div className="overflow-hidden rounded-[1.35rem] border border-zinc-200 bg-zinc-100">
              {latestImageUrl ? (
                <img
                  src={latestImageUrl}
                  alt="Latest iPhone camera frame"
                  className="aspect-square w-full object-cover"
                />
              ) : (
                <div className="flex aspect-square items-center justify-center bg-[radial-gradient(circle_at_center,_rgba(125,211,252,0.22),_transparent_55%),linear-gradient(180deg,_#f8fafc,_#e2e8f0)] px-8 text-center text-sm text-zinc-500">
                  Live frames and shutter captures will appear here as soon as
                  the phone joins the session.
                </div>
              )}
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
                <div className="text-xs font-medium uppercase tracking-[0.22em] text-zinc-500">
                  Preview
                </div>
                <div className="mt-2 text-sm font-medium text-zinc-900">
                  {formatTimestamp(session?.latest_preview?.created_at)}
                </div>
                <div className="mt-1 text-xs text-zinc-600">
                  Real-time beam frames stay lightweight and refresh in place.
                </div>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3">
                <div className="text-xs font-medium uppercase tracking-[0.22em] text-zinc-500">
                  Shutter
                </div>
                <div className="mt-2 text-sm font-medium text-zinc-900">
                  {formatTimestamp(session?.latest_capture?.created_at)}
                </div>
                <div className="mt-1 text-xs text-zinc-600">
                  Captured stills are promoted into the production queue
                  automatically.
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
