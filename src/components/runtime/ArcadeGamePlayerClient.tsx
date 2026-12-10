"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  Clock,
  Maximize2,
  Play,
  RotateCcw,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import { formatDurationSeconds } from "@/lib/utils";
import {
  buildPhaserSandboxHtml,
  type MoggBridgeMessage,
} from "@/sdk/mogg-game-sdk";
import type { PlayableGameBundle } from "@/services/runtime.service";

export function ArcadeGamePlayerClient({
  bundle,
  context = "main_platform",
  referralId = null,
}: {
  bundle: PlayableGameBundle;
  context?: "main_platform" | "waiting_room_demo" | "collab_page";
  referralId?: string | null;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [runKey, setRunKey] = useState(0);
  const [nonce, setNonce] = useState(
    () => `live-${Math.random().toString(36).slice(2, 10)}`
  );
  const [started, setStarted] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [score, setScore] = useState(0);
  const [completedBanner, setCompletedBanner] = useState<string | null>(null);
  const [watchdogHalted, setWatchdogHalted] = useState(false);

  // AI Media player state
  const [currentNodeId, setCurrentNodeId] = useState<string>(
    bundle.aiMediaGraph?.startNodeId ?? "intro"
  );

  const maxSessionSeconds =
    (bundle.version?.maxSessionMinutes ?? 20) * 60;

  // Start session in Supabase when player clicks Play
  async function handleStartGame() {
    setStarted(true);
    setWatchdogHalted(false);
    setCompletedBanner(null);
    setElapsedSeconds(0);
    setScore(0);
    setCurrentNodeId(bundle.aiMediaGraph?.startNodeId ?? "intro");
    setNonce(`live-${Math.random().toString(36).slice(2, 10)}`);
    setRunKey((k) => k + 1);

    try {
      const res = await fetch("/api/runtime/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "start",
          gameId: bundle.game.id,
          versionId: bundle.version?.id ?? null,
          slotId: bundle.slot?.id ?? null,
          referralId,
          context,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setSessionId(data.sessionId ?? null);
      }
    } catch {
      // Non-fatal telemetry failure
    }
  }

  // Execution timer + resource watchdog
  useEffect(() => {
    if (!started || watchdogHalted) return;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => {
        const next = prev + 1;
        if (next >= maxSessionSeconds) {
          setWatchdogHalted(true);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [started, watchdogHalted, maxSessionSeconds]);

  // Periodic heartbeat every 20s
  useEffect(() => {
    if (!started || !sessionId || elapsedSeconds === 0) return;
    if (elapsedSeconds % 20 !== 0) return;

    fetch("/api/runtime/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "heartbeat",
        sessionId,
        durationSeconds: elapsedSeconds,
        score,
      }),
    }).catch(() => {});
  }, [started, sessionId, elapsedSeconds, score]);

  // Listen to isolated MoggSDK postMessage bridge
  useEffect(() => {
    if (!started) return;
    function onMessage(ev: MessageEvent) {
      const msg = ev.data as MoggBridgeMessage | undefined;
      if (!msg || msg.source !== "MOGG_GAME_SANDBOX" || msg.nonce !== nonce) {
        return;
      }

      if (msg.type === "MOGG_SCORE") {
        setScore(Number(msg.payload?.score ?? 0));
      } else if (msg.type === "MOGG_COMPLETE") {
        const finalScore = Number(msg.payload?.finalScore ?? score);
        setScore(finalScore);
        setCompletedBanner(
          `Run Complete! Score: ${finalScore} · +10 Free Arcade Points`
        );
        if (sessionId) {
          fetch("/api/runtime/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "heartbeat",
              sessionId,
              durationSeconds: elapsedSeconds,
              completed: true,
              score: finalScore,
            }),
          }).catch(() => {});
        }
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [started, nonce, sessionId, elapsedSeconds, score]);

  const sandboxHtml = useMemo(() => {
    if (bundle.game.gameType === "ai_media" || !bundle.phaserEntryCode) {
      return null;
    }
    return buildPhaserSandboxHtml({
      title: bundle.game.title,
      entryJsCode: bundle.phaserEntryCode,
      nonce,
      r2PublicBaseUrl: process.env.NEXT_PUBLIC_R2_PUBLIC_BASE_URL,
    });
  }, [bundle.game.gameType, bundle.game.title, bundle.phaserEntryCode, nonce]);

  function handleFullscreen() {
    containerRef.current?.requestFullscreen?.().catch(() => {});
  }

  const activeMediaNode = bundle.aiMediaGraph?.nodes.find(
    (n) => n.id === currentNodeId
  );

  return (
    <div
      ref={containerRef}
      className="overflow-hidden rounded-3xl border border-violet-500/35 bg-arcade-surface shadow-neon"
    >
      {/* Top Runtime HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-arcade-border bg-arcade-bg/80 px-5 py-3">
        <div className="flex items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 font-bold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Isolated Runtime
          </span>
          <span className="inline-flex items-center gap-1 font-mono text-arcade-muted">
            <Clock className="h-3.5 w-3.5 text-cyan-400" />
            {formatDurationSeconds(elapsedSeconds)}
          </span>
          <span className="inline-flex items-center gap-1 font-mono font-bold text-fuchsia-300">
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            Score: {score}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {started && (
            <button
              type="button"
              onClick={handleStartGame}
              className="inline-flex items-center gap-1 rounded-xl border border-arcade-border bg-arcade-surface px-3 py-1.5 text-xs font-bold text-white hover:border-violet-500"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Restart
            </button>
          )}
          <button
            type="button"
            onClick={handleFullscreen}
            className="inline-flex items-center gap-1 rounded-xl border border-arcade-border bg-arcade-surface px-3 py-1.5 text-xs font-bold text-arcade-muted hover:text-white"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Fullscreen
          </button>
        </div>
      </div>

      {/* Completion Toast */}
      {completedBanner && (
        <div className="flex items-center justify-between border-b border-emerald-500/30 bg-emerald-950/50 px-5 py-2.5 text-xs font-bold text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <Award className="h-4 w-4 text-amber-400" />
            {completedBanner}
          </span>
          <button
            type="button"
            onClick={handleStartGame}
            className="rounded-lg bg-white/15 px-3 py-1 text-white hover:bg-white/25"
          >
            Play Again
          </button>
        </div>
      )}

      {/* Main Viewport */}
      <div className="relative aspect-video w-full bg-[#070411]">
        {watchdogHalted ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-400" />
            <h2 className="mt-3 text-lg font-extrabold text-white">
              Session Execution Limit Reached
            </h2>
            <p className="mt-1 max-w-md text-xs text-arcade-muted">
              MOGG AI&apos;s runtime watchdog paused this game after{" "}
              {bundle.version?.maxSessionMinutes ?? 20} minutes to protect
              browser resources.
            </p>
            <button
              type="button"
              onClick={handleStartGame}
              className="mt-4 rounded-xl bg-arcade-cta px-5 py-2.5 text-xs font-extrabold text-white shadow-neon"
            >
              Start Fresh Run
            </button>
          </div>
        ) : !started ? (
          <div className="relative flex h-full w-full items-center justify-center">
            {bundle.game.thumbnailUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={bundle.game.thumbnailUrl}
                alt={bundle.game.title}
                className="absolute inset-0 h-full w-full object-cover opacity-35 blur-[2px]"
              />
            )}
            <div className="relative z-10 flex flex-col items-center p-6 text-center">
              <button
                type="button"
                onClick={handleStartGame}
                className="inline-flex items-center gap-3 rounded-2xl bg-arcade-cta px-8 py-4 text-base font-black text-white shadow-neon transition hover:scale-105"
              >
                <Play className="h-5 w-5 fill-current" />
                Launch {bundle.game.title}
              </button>
              <p className="mt-3 text-xs text-violet-200/80">
                Sandboxed browser execution · Zero external network access
              </p>
            </div>
          </div>
        ) : bundle.runtimeLoadError ? (
          <div className="flex h-full flex-col items-center justify-center p-8 text-center">
            <AlertTriangle className="h-10 w-10 text-red-400" />
            <p className="mt-3 text-sm font-bold text-white">
              Unable to Boot Game Package
            </p>
            <p className="mt-1 text-xs text-red-300">
              {bundle.runtimeLoadError}
            </p>
          </div>
        ) : bundle.game.gameType === "ai_media" && activeMediaNode ? (
          <div className="flex h-full flex-col justify-between p-5">
            <div className="flex-1 overflow-hidden rounded-2xl bg-black">
              {activeMediaNode.videoUrl ? (
                <video
                  key={activeMediaNode.id}
                  src={activeMediaNode.videoUrl}
                  controls
                  autoPlay
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-arcade-muted">
                  Video clip missing for scene {activeMediaNode.label}.
                </div>
              )}
            </div>

            <div className="mt-4 space-y-2.5">
              <p className="text-sm font-extrabold text-white">
                {activeMediaNode.prompt}
              </p>
              {activeMediaNode.choices.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {activeMediaNode.choices.map((c, idx) => (
                    <button
                      key={`${activeMediaNode.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        const nextScore = score + c.pointsDelta;
                        setScore(nextScore);
                        setCurrentNodeId(c.nextNodeId);
                      }}
                      className="flex items-center justify-between rounded-xl border border-violet-500/40 bg-violet-950/60 px-4 py-2.5 text-left text-xs font-bold text-white hover:bg-violet-800/70"
                    >
                      <span>{c.label}</span>
                      <span className="font-mono text-cyan-300">
                        {c.pointsDelta >= 0
                          ? `+${c.pointsDelta}`
                          : c.pointsDelta}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCompletedBanner(
                      `Ending Reached! Final Score: ${score} · +10 Free Arcade Points`
                    );
                    if (sessionId) {
                      fetch("/api/runtime/session", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          action: "heartbeat",
                          sessionId,
                          durationSeconds: elapsedSeconds,
                          completed: true,
                          score,
                        }),
                      }).catch(() => {});
                    }
                  }}
                  className="rounded-xl bg-arcade-cta px-4 py-2 text-xs font-extrabold text-white shadow-neon"
                >
                  Complete Run &amp; Claim +10 Arcade Points
                </button>
              )}
            </div>
          </div>
        ) : sandboxHtml ? (
          <iframe
            key={runKey}
            title={`${bundle.game.title} — Isolated Sandbox`}
            sandbox="allow-scripts"
            srcDoc={sandboxHtml}
            className="h-full w-full border-0"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-arcade-muted">
            No playable package or media outcome tree configured for this game.
          </div>
        )}
      </div>
    </div>
  );
}
