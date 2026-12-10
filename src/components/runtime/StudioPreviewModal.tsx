"use client";

import { useEffect, useMemo, useState } from "react";
import { Play, RotateCcw, ShieldCheck, Terminal, X } from "lucide-react";
import type { AiMediaGraph } from "@/lib/validation/submissions";
import {
  buildPhaserSandboxHtml,
  type MoggBridgeMessage,
} from "@/sdk/mogg-game-sdk";
import type { GameType } from "@/types/database";

interface StudioPreviewModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  gameType: GameType;
  aiMediaGraph?: AiMediaGraph;
  phaserEntryCode?: string;
}

export function StudioPreviewModal({
  open,
  onClose,
  title,
  gameType,
  aiMediaGraph,
  phaserEntryCode,
}: StudioPreviewModalProps) {
  const [nonce] = useState(() => `preview-${Math.random().toString(36).slice(2, 10)}`);
  const [events, setEvents] = useState<MoggBridgeMessage[]>([]);
  const [currentNodeId, setCurrentNodeId] = useState<string>(
    aiMediaGraph?.startNodeId ?? "intro"
  );
  const [mediaScore, setMediaScore] = useState(0);

  useEffect(() => {
    if (!open) return;
    setEvents([]);
    setCurrentNodeId(aiMediaGraph?.startNodeId ?? "intro");
    setMediaScore(0);
  }, [open, aiMediaGraph?.startNodeId]);

  useEffect(() => {
    if (!open) return;
    function onMessage(ev: MessageEvent) {
      const data = ev.data as MoggBridgeMessage | undefined;
      if (
        !data ||
        data.source !== "MOGG_GAME_SANDBOX" ||
        data.nonce !== nonce
      ) {
        return;
      }
      setEvents((prev) => [data, ...prev].slice(0, 25));
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [open, nonce]);

  const sandboxHtml = useMemo(() => {
    if (gameType === "ai_media" || !phaserEntryCode) return null;
    return buildPhaserSandboxHtml({
      title,
      entryJsCode: phaserEntryCode,
      nonce,
      r2PublicBaseUrl: process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL,
    });
  }, [gameType, phaserEntryCode, title, nonce]);

  if (!open) return null;

  const currentNode = aiMediaGraph?.nodes.find((n) => n.id === currentNodeId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-violet-500/40 bg-arcade-surface shadow-neon">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-arcade-border px-6 py-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-extrabold text-white">
                Isolated Sandbox Preview — {title || "Untitled Draft"}
              </h2>
              <p className="text-[11px] text-arcade-muted">
                Opaque-origin iframe · <code>connect-src &apos;none&apos;</code>{" "}
                · MoggSDK bridge active
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-arcade-border p-2 text-arcade-muted hover:text-white"
            aria-label="Close Preview"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Viewport */}
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {gameType === "ai_media" ? (
              <div className="overflow-hidden rounded-2xl border border-arcade-border bg-arcade-bg">
                {currentNode ? (
                  <div className="space-y-4 p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="rounded-full bg-fuchsia-500/20 px-3 py-1 font-bold text-fuchsia-200">
                        Scene: {currentNode.label}
                      </span>
                      <span className="font-mono font-bold text-cyan-300">
                        Score: {mediaScore}
                      </span>
                    </div>

                    {currentNode.videoUrl ? (
                      <video
                        key={currentNode.id}
                        src={currentNode.videoUrl}
                        controls
                        autoPlay
                        className="aspect-video w-full rounded-xl bg-black"
                      />
                    ) : (
                      <div className="flex aspect-video items-center justify-center rounded-xl border border-dashed border-arcade-border text-xs text-arcade-muted">
                        Add a video URL for &ldquo;{currentNode.label}&rdquo; to
                        preview playback.
                      </div>
                    )}

                    <p className="text-sm font-bold text-white">
                      {currentNode.prompt}
                    </p>

                    {currentNode.choices.length > 0 ? (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {currentNode.choices.map((c, i) => (
                          <button
                            key={`${currentNode.id}-${i}`}
                            type="button"
                            onClick={() => {
                              setMediaScore((s) => s + c.pointsDelta);
                              setCurrentNodeId(c.nextNodeId);
                            }}
                            className="flex items-center justify-between rounded-xl border border-violet-500/40 bg-violet-950/50 px-4 py-2.5 text-left text-xs font-bold text-white transition hover:bg-violet-800/60"
                          >
                            <span>{c.label}</span>
                            <span className="font-mono text-cyan-300">
                              {c.pointsDelta >= 0 ? `+${c.pointsDelta}` : c.pointsDelta}
                            </span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
                        <span>Ending reached! Final Score: {mediaScore}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setCurrentNodeId(
                              aiMediaGraph?.startNodeId ?? "intro"
                            );
                            setMediaScore(0);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1 font-bold text-white hover:bg-white/20"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          Replay
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="flex aspect-video items-center justify-center p-6 text-xs text-arcade-muted">
                    No valid starting outcome node configured yet.
                  </div>
                )}
              </div>
            ) : sandboxHtml ? (
              <iframe
                title={`${title} Isolated Sandbox`}
                sandbox="allow-scripts"
                srcDoc={sandboxHtml}
                className="aspect-video w-full rounded-2xl border border-arcade-border bg-black"
              />
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center rounded-2xl border border-dashed border-arcade-border bg-arcade-bg p-8 text-center">
                <Play className="h-10 w-10 text-violet-400/50" />
                <p className="mt-3 text-sm font-bold text-white">
                  Upload or Select a Phaser .zip Package to Preview
                </p>
                <p className="mt-1 max-w-md text-xs text-arcade-muted">
                  You can also download the MOGG AI Phaser 3 Starter Template
                  right from the editor and drop it in to test live sandbox
                  execution.
                </p>
              </div>
            )}
          </div>

          {/* MoggSDK Bridge Telemetry Log */}
          <div className="flex flex-col rounded-2xl border border-arcade-border bg-arcade-bg p-4 lg:col-span-4">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-200">
              <Terminal className="h-4 w-4 text-cyan-400" />
              MoggSDK Bridge Events
            </h3>
            <div className="mt-3 flex-1 space-y-2 overflow-y-auto font-mono text-[11px]">
              {events.length > 0 ? (
                events.map((ev, idx) => (
                  <div
                    key={`${ev.timestamp}-${idx}`}
                    className="rounded-lg border border-arcade-border/80 bg-arcade-surface px-2.5 py-2"
                  >
                    <span className="font-bold text-fuchsia-300">
                      {ev.type}
                    </span>
                    <pre className="mt-1 overflow-x-auto text-[10px] text-arcade-muted">
                      {JSON.stringify(ev.payload ?? {})}
                    </pre>
                  </div>
                ))
              ) : (
                <p className="text-arcade-muted">
                  Listening for <code>MOGG_READY</code>,{" "}
                  <code>MOGG_SCORE</code>, and <code>MOGG_COMPLETE</code>{" "}
                  messages from the isolated frame...
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
