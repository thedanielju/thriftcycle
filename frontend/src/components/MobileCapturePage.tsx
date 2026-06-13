import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ChangeEvent,
} from "react";

import { Camera, Circle, ScanQrCode, Video } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  connectCaptureSession,
  getCaptureSession,
  uploadCaptureImage,
} from "@/services/dataService";
import type { CaptureImage, CaptureSession } from "@/types";

type MobileCapturePageProps = {
  sessionId: string;
  sessionToken: string;
};

const LIVE_BEAM_INTERVAL_MS = 1600;
const MAX_CAPTURE_DIMENSION = 1280;

function formatTimestamp(timestamp?: string | null) {
  if (!timestamp) {
    return "Waiting";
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

export default function MobileCapturePage({
  sessionId,
  sessionToken,
}: MobileCapturePageProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const previewUploadRef = useRef(false);
  const captureUploadRef = useRef(false);

  const [session, setSession] = useState<CaptureSession | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [hasLiveCamera, setHasLiveCamera] = useState(false);
  const [liveBeamEnabled, setLiveBeamEnabled] = useState(false);
  const [captureState, setCaptureState] = useState<
    "idle" | "capturing" | "captured" | "error"
  >("idle");
  const [latestStill, setLatestStill] = useState<CaptureImage | null>(null);

  const uploadLivePreview = useEffectEvent(() => {
    if (previewUploadRef.current) {
      return;
    }

    previewUploadRef.current = true;
    void uploadCurrentFrame("preview").finally(() => {
      previewUploadRef.current = false;
    });
  });

  useEffect(() => {
    let cancelled = false;

    connectCaptureSession(sessionId, {
      session_token: sessionToken,
      device_label: "iPhone Companion",
    })
      .then((connectedSession) => {
        if (!cancelled) {
          setSession(connectedSession);
          setLatestStill(connectedSession.latest_capture ?? null);
          setSessionError(null);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setSessionError(
            error instanceof Error
              ? error.message
              : "This phone could not join the capture session.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [sessionId, sessionToken]);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          "Live camera preview is not available in this browser. Use the fallback camera picker below.",
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 1280 },
          },
        });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
        setHasLiveCamera(true);
        setCameraError(null);
      } catch (error: unknown) {
        setCameraError(
          error instanceof Error
            ? error.message
            : "Camera access was denied or unavailable.",
        );
        setHasLiveCamera(false);
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!liveBeamEnabled || !hasLiveCamera) {
      return;
    }

    const intervalId = window.setInterval(() => {
      uploadLivePreview();
    }, LIVE_BEAM_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [hasLiveCamera, liveBeamEnabled]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void getCaptureSession(sessionId)
        .then((nextSession) => {
          setSession(nextSession);
          setLatestStill(nextSession.latest_capture ?? null);
        })
        .catch(() => undefined);
    }, 6000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [sessionId]);

  async function buildFrameFile(
    mode: "preview" | "capture",
  ): Promise<{
    file: File;
    width: number;
    height: number;
  } | null> {
    const video = videoRef.current;
    const canvas = canvasRef.current;

    if (!video || !canvas || !video.videoWidth || !video.videoHeight) {
      return null;
    }

    const scale = Math.min(
      1,
      MAX_CAPTURE_DIMENSION / Math.max(video.videoWidth, video.videoHeight),
    );
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));

    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    context.drawImage(video, 0, 0, width, height);

    // we compress preview frames harder than shutter stills because previews are
    // high frequency live beam while a still has to survive as the durable record.
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(
        resolve,
        "image/jpeg",
        mode === "preview" ? 0.62 : 0.84,
      );
    });

    if (!blob) {
      return null;
    }

    return {
      file: new File([blob], `${mode}-${Date.now()}.jpg`, {
        type: "image/jpeg",
      }),
      width,
      height,
    };
  }

  function mergeCaptureIntoSession(image: CaptureImage) {
    setSession((current) => {
      if (!current) {
        return current;
      }

      // preview frames are throwaway live beam, so they only refresh the latest
      // preview slot and never enter the durable capture history.
      if (image.mode === "preview") {
        return {
          ...current,
          status: "connected",
          connected_at: current.connected_at ?? image.created_at,
          last_seen_at: image.created_at,
          latest_preview: image,
        };
      }

      return {
        ...current,
        status: "connected",
        connected_at: current.connected_at ?? image.created_at,
        last_seen_at: image.created_at,
        latest_capture: image,
        recent_captures: [
          image,
          ...current.recent_captures.filter(
            (capture) => capture.image_id !== image.image_id,
          ),
        ].slice(0, 8),
      };
    });
  }

  async function uploadCurrentFrame(mode: "preview" | "capture") {
    const frame = await buildFrameFile(mode);
    if (!frame) {
      if (mode === "capture") {
        setCaptureState("error");
      }
      return;
    }

    const image = await uploadCaptureImage(sessionId, {
      session_token: sessionToken,
      mode,
      source: "camera",
      file: frame.file,
      width: frame.width,
      height: frame.height,
    });

    mergeCaptureIntoSession(image);
    if (mode === "capture") {
      setLatestStill(image);
    }
  }

  async function captureStill() {
    if (captureUploadRef.current) {
      return;
    }

    captureUploadRef.current = true;
    setCaptureState("capturing");
    try {
      await uploadCurrentFrame("capture");
      setCaptureState("captured");
      setSessionError(null);
    } catch (error: unknown) {
      setCaptureState("error");
      setSessionError(
        error instanceof Error
          ? error.message
          : "The shutter image could not be uploaded.",
      );
    } finally {
      captureUploadRef.current = false;
    }
  }

  async function handleFallbackFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }

    setCaptureState("capturing");
    try {
      const image = await uploadCaptureImage(sessionId, {
        session_token: sessionToken,
        mode: "capture",
        source: "file",
        file,
      });
      mergeCaptureIntoSession(image);
      setLatestStill(image);
      setCaptureState("captured");
      setSessionError(null);
    } catch (error: unknown) {
      setCaptureState("error");
      setSessionError(
        error instanceof Error
          ? error.message
          : "The selected image could not be uploaded.",
      );
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(14,165,233,0.24),_transparent_34%),linear-gradient(180deg,_#020617,_#0f172a_62%,_#111827)] px-4 py-5 text-white">
      <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] w-full max-w-md flex-col gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sky-200">
            <ScanQrCode className="h-4 w-4" />
            <span className="text-xs font-medium uppercase tracking-[0.28em]">
              ThriftCycle Mobile
            </span>
          </div>
          <div className="text-3xl font-semibold tracking-tight">
            Beam the rack shot straight in
          </div>
          <p className="text-sm leading-6 text-slate-300">
            Keep live beam on for desktop preview, then use the shutter when the
            frame looks right. Captured stills show up in the production queue
            immediately.
          </p>
        </div>

        <Card className="overflow-hidden rounded-[1.75rem] border-white/10 bg-white/6 text-white shadow-2xl backdrop-blur">
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge className="bg-sky-400 text-slate-950">
                {session?.status === "connected" ? "Connected" : "Joining"}
              </Badge>
              <Badge className="bg-white/10 text-slate-200">
                Session {session?.session_id ?? sessionId}
              </Badge>
            </div>

            <div className="overflow-hidden rounded-[1.5rem] border border-white/10 bg-black">
              {hasLiveCamera ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="aspect-[3/4] w-full object-cover"
                />
              ) : (
                <div className="flex aspect-[3/4] items-center justify-center bg-[radial-gradient(circle_at_center,_rgba(14,165,233,0.2),_transparent_42%),linear-gradient(180deg,_#0f172a,_#020617)] px-6 text-center text-sm text-slate-300">
                  {cameraError ??
                    "Waiting for camera permission so the live view can start."}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                type="button"
                variant="secondary"
                className={
                  liveBeamEnabled
                    ? "border-sky-300 bg-sky-300 text-slate-950 hover:bg-sky-200"
                    : "border-white/15 bg-white/8 text-white hover:bg-white/12"
                }
                onClick={() => setLiveBeamEnabled((value) => !value)}
                disabled={!hasLiveCamera}
              >
                <Video className="mr-2 h-4 w-4" />
                {liveBeamEnabled ? "Pause Beam" : "Start Beam"}
              </Button>

              <label className="inline-flex cursor-pointer items-center justify-center rounded-md border border-white/15 bg-white/8 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/12">
                <Camera className="mr-2 h-4 w-4" />
                Fallback Upload
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(event) => void handleFallbackFile(event)}
                />
              </label>
            </div>

            <div className="flex items-center justify-center pt-1">
              <button
                type="button"
                onClick={() => void captureStill()}
                disabled={!hasLiveCamera || captureState === "capturing"}
                className="group relative flex h-24 w-24 items-center justify-center rounded-full border border-white/15 bg-white/10 transition hover:bg-white/14 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <span className="absolute inset-2 rounded-full border border-white/30 bg-white/12" />
                <Circle className="relative h-12 w-12 fill-white text-white transition group-hover:scale-95" />
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
                <div className="text-xs font-medium uppercase tracking-[0.24em] text-slate-400">
                  Phone Status
                </div>
                <div className="mt-2 text-sm text-white">
                  {captureState === "capturing"
                    ? "Uploading still"
                    : captureState === "captured"
                      ? "Still delivered"
                      : captureState === "error"
                        ? "Upload failed"
                        : "Ready for shutter"}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  Last server touch {formatTimestamp(session?.last_seen_at)}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 p-3">
                <div className="text-xs font-medium uppercase tracking-[0.24em] text-slate-400">
                  Latest Still
                </div>
                <div className="mt-2 text-sm text-white">
                  {formatTimestamp(
                    latestStill?.created_at ?? session?.latest_capture?.created_at,
                  )}
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {session?.recent_captures.length ?? 0} captured stills in this
                  session
                </div>
              </div>
            </div>

            {sessionError && (
              <div className="rounded-2xl border border-red-400/30 bg-red-500/12 px-3 py-2 text-sm text-red-100">
                {sessionError}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-[1.75rem] border-white/10 bg-white/6 text-white backdrop-blur">
          <CardContent className="space-y-3 p-4">
            <div className="text-xs font-medium uppercase tracking-[0.24em] text-slate-400">
              Most Recent Shutter
            </div>
            <div className="overflow-hidden rounded-[1.25rem] border border-white/10 bg-black/20">
              {latestStill?.image_url ? (
                <img
                  src={latestStill.image_url}
                  alt="Most recent uploaded shutter frame"
                  className="aspect-square w-full object-cover"
                />
              ) : (
                <div className="flex aspect-square items-center justify-center px-8 text-center text-sm text-slate-400">
                  The next shutter image will land here after upload so you can
                  confirm what the desktop station received.
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <canvas ref={canvasRef} className="hidden" />
      </div>
    </main>
  );
}
