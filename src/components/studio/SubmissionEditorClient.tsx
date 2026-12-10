"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import JSZip from "jszip";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Code2,
  Download,
  Eye,
  FileArchive,
  Film,
  ImageIcon,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import {
  GAME_CATEGORIES,
  type AiMediaGraph,
  type AiMediaOutcomeNode,
} from "@/lib/validation/submissions";
import type { SubmissionDetailPayload } from "@/services/submissions.service";
import type { ValidationReport } from "@/services/validator.service";
import type { AssetKind, GameType } from "@/types/database";
import { StudioPreviewModal } from "@/components/runtime/StudioPreviewModal";

async function sha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const DEFAULT_AI_MEDIA_GRAPH: AiMediaGraph = {
  startNodeId: "intro",
  nodes: [
    {
      id: "intro",
      label: "Opening Scene",
      prompt: "What chaotic move do you make?",
      videoUrl: "",
      choices: [],
      isEnding: true,
    },
  ],
};

export function SubmissionEditorClient({
  mode,
  initialDetail,
  initialGameType = "coded",
  r2Ready,
}: {
  mode: "create" | "edit";
  initialDetail?: SubmissionDetailPayload;
  initialGameType?: GameType;
  r2Ready: boolean;
}) {
  const router = useRouter();
  const submissionState = initialDetail?.submission.state ?? "DRAFT";
  const isEditable = mode === "create" || submissionState === "DRAFT";

  const [gameType, setGameType] = useState<GameType>(
    initialDetail?.game.game_type ?? initialGameType
  );
  const [title, setTitle] = useState(initialDetail?.game.title ?? "");
  const [shortDescription, setShortDescription] = useState(
    initialDetail?.game.short_description ?? ""
  );
  const [description, setDescription] = useState(
    initialDetail?.game.description ?? ""
  );
  const [rules, setRules] = useState(initialDetail?.game.rules ?? "");
  const [category, setCategory] = useState(
    initialDetail?.game.category ?? "arcade"
  );
  const [versionString, setVersionString] = useState(
    initialDetail?.version.version_string ?? "1.0.0"
  );
  const [rightsConfirmed, setRightsConfirmed] = useState(
    initialDetail?.submission.rights_confirmed ?? false
  );
  const [rightsNotes, setRightsNotes] = useState(
    String(
      (initialDetail?.game.rights_declaration as { notes?: string } | undefined)
        ?.notes ?? ""
    )
  );

  const initialGraph = (
    initialDetail?.version.runtime_manifest as {
      aiMediaGraph?: AiMediaGraph;
    } | null
  )?.aiMediaGraph;

  const [aiMediaGraph, setAiMediaGraph] = useState<AiMediaGraph>(
    initialGraph?.nodes?.length ? initialGraph : DEFAULT_AI_MEDIA_GRAPH
  );

  const [assets, setAssets] = useState(initialDetail?.assets ?? []);
  const [localPhaserCode, setLocalPhaserCode] = useState<string | undefined>(
    undefined
  );
  const [previewOpen, setPreviewOpen] = useState(false);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const validationReport = (
    initialDetail?.submission.validation_report as
      | ValidationReport
      | undefined
  )?.checks
    ? (initialDetail?.submission.validation_report as ValidationReport)
    : null;

  async function handleCreateDraft(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyAction("create");

    try {
      const res = await fetch("/api/studio/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          shortDescription,
          description,
          rules,
          category,
          gameType,
          versionString,
          rightsConfirmed,
          rightsNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to create draft.");
      router.push(`/studio/submissions/${data.submissionId}`);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save draft.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSaveDraft() {
    if (!initialDetail) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyAction("save");

    try {
      const updatedManifest = {
        ...(initialDetail.version.runtime_manifest ?? {}),
        gameType,
        ...(gameType === "ai_media" ? { aiMediaGraph } : {}),
      };

      const res = await fetch(
        `/api/studio/submissions/${initialDetail.submission.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            shortDescription,
            description,
            rules,
            category,
            gameType,
            versionString,
            rightsConfirmed,
            rightsNotes,
            runtimeManifest: updatedManifest,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to update draft.");
      setSuccessMsg("Draft saved to Supabase.");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleAssetUpload(
    file: File,
    assetKind: AssetKind
  ) {
    if (!initialDetail) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyAction(`upload-${assetKind}`);

    try {
      // If it's a ZIP game package, also extract entry JS locally for instant Sandbox Preview
      if (assetKind === "game_package") {
        try {
          const zip = await JSZip.loadAsync(file);
          const manifestEntry = zip.file("mogg.manifest.json");
          let entryPath = "index.js";
          if (manifestEntry) {
            const parsed = JSON.parse(await manifestEntry.async("string"));
            if (parsed?.runtime?.entry) entryPath = parsed.runtime.entry;
          }
          const jsObj = zip.file(entryPath);
          if (jsObj) {
            setLocalPhaserCode(await jsObj.async("string"));
          }
        } catch {
          // Server validator will surface exact ZIP issues on submit
        }
      }

      const hash = await sha256Hex(file);

      const presignRes = await fetch("/api/storage/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assetKind,
          gameId: initialDetail.game.id,
          fileName: file.name,
          mimeType: file.type || "application/zip",
          byteSize: file.size,
          sha256Hash: hash,
        }),
      });
      const presign = await presignRes.json();
      if (!presignRes.ok) {
        throw new Error(presign.error ?? "Could not presign R2 upload.");
      }

      const putRes = await fetch(presign.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": file.type || "application/zip",
        },
        body: file,
      });

      if (!putRes.ok) {
        throw new Error(
          `R2 upload failed (HTTP ${putRes.status}). Ensure your R2 API token has Object Read & Write permission and bucket CORS allows PUT.`
        );
      }

      const regRes = await fetch("/api/studio/assets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gameId: initialDetail.game.id,
          versionId: initialDetail.version.id,
          assetKind,
          fileName: file.name,
          r2Bucket: presign.r2Bucket,
          r2Key: presign.r2Key,
          publicUrl: presign.publicUrl,
          mimeType: file.type || "application/zip",
          byteSize: file.size,
          sha256Hash: hash,
          rightsConfirmed: true,
        }),
      });
      const regData = await regRes.json();
      if (!regRes.ok) {
        throw new Error(regData.error ?? "Asset uploaded but failed to register in DB.");
      }

      setAssets((prev) => [regData.asset, ...prev]);
      setSuccessMsg(`Uploaded & registered ${file.name} (${assetKind}).`);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSubmitForValidation() {
    if (!initialDetail) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setBusyAction("submit");

    try {
      // Persist latest draft edits first
      await handleSaveDraft();

      const res = await fetch(
        `/api/studio/submissions/${initialDetail.submission.id}/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "submit" }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Validation failed.");

      if (data.finalState === "PENDING") {
        setSuccessMsg(
          "Passed automated validation! Your game is now PENDING in the Waiting Room."
        );
      } else {
        setErrorMsg(
          "Automated validation flagged issues. Review the Validation Report below and click Reopen Draft to fix."
        );
      }
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleReopenDraft() {
    if (!initialDetail) return;
    setErrorMsg(null);
    setBusyAction("reopen");
    try {
      const res = await fetch(
        `/api/studio/submissions/${initialDetail.submission.id}/submit`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reopen" }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not reopen draft.");
      setSuccessMsg("Submission reopened to DRAFT for revision.");
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reopen failed.");
    } finally {
      setBusyAction(null);
    }
  }

  function addOutcomeNode() {
    const nextIdx = aiMediaGraph.nodes.length + 1;
    const newNode: AiMediaOutcomeNode = {
      id: `scene_${nextIdx}`,
      label: `Outcome Scene #${nextIdx}`,
      prompt: "What happens next?",
      videoUrl: "",
      choices: [],
      isEnding: true,
    };
    setAiMediaGraph({
      ...aiMediaGraph,
      nodes: [...aiMediaGraph.nodes, newNode],
    });
  }

  function updateOutcomeNode(index: number, patch: Partial<AiMediaOutcomeNode>) {
    const updated = aiMediaGraph.nodes.map((n, i) =>
      i === index ? { ...n, ...patch } : n
    );
    setAiMediaGraph({ ...aiMediaGraph, nodes: updated });
  }

  function removeOutcomeNode(index: number) {
    if (aiMediaGraph.nodes.length <= 1) return;
    const updated = aiMediaGraph.nodes.filter((_, i) => i !== index);
    setAiMediaGraph({
      startNodeId: updated[0].id,
      nodes: updated,
    });
  }

  return (
    <div className="space-y-6">
      {/* Status Alerts */}
      {errorMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-red-500/40 bg-red-950/40 px-4 py-3 text-xs font-medium text-red-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-200">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Top Action Bar for Existing Submissions */}
      {mode === "edit" && initialDetail && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-arcade-border bg-arcade-surface px-5 py-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-full border border-violet-500/40 bg-violet-950/60 px-3 py-1 font-mono text-xs font-bold text-violet-200">
              STATE: {submissionState}
            </span>
            <span className="font-mono text-xs text-arcade-muted">
              v{versionString} · {gameType.replace("_", " ")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/40 px-3.5 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-900/50"
            >
              <Eye className="h-3.5 w-3.5" />
              Sandbox Preview
            </button>

            {isEditable && (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSaveDraft}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-arcade-border bg-arcade-elevated px-3.5 py-2 text-xs font-bold text-white transition hover:border-violet-500 disabled:opacity-60"
                >
                  {busyAction === "save" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Save className="h-3.5 w-3.5" />
                  )}
                  Save Draft
                </button>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSubmitForValidation}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-arcade-cta px-4 py-2 text-xs font-extrabold text-white shadow-neon transition hover:opacity-95 disabled:opacity-60"
                >
                  {busyAction === "submit" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Submit for Validation
                </button>
              </>
            )}

            {submissionState === "REJECTED" && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleReopenDraft}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/20 px-4 py-2 text-xs font-extrabold text-amber-200 ring-1 ring-amber-500/40 hover:bg-amber-500/30"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reopen as Draft
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Form */}
      <form
        onSubmit={mode === "create" ? handleCreateDraft : (e) => e.preventDefault()}
        className="grid grid-cols-1 gap-6 lg:grid-cols-12"
      >
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Game Type Track Selector */}
          <section className="rounded-2xl border border-arcade-border bg-arcade-surface p-6">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-violet-200">
              1. Game Architecture Track
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              {(
                [
                  {
                    id: "ai_media",
                    label: "AI-Generated Media",
                    desc: "Branching pre-rendered video outcomes",
                    icon: Film,
                  },
                  {
                    id: "coded",
                    label: "Coded Phaser Game",
                    desc: "Isolated JS/TS Phaser 3 bundle",
                    icon: Code2,
                  },
                  {
                    id: "hybrid",
                    label: "Hybrid Game",
                    desc: "AI art/video + Phaser game logic",
                    icon: Layers,
                  },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = gameType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={!isEditable}
                    onClick={() => setGameType(opt.id)}
                    className={`rounded-2xl border p-4 text-left transition ${
                      active
                        ? "border-fuchsia-500 bg-fuchsia-950/30 shadow-neon"
                        : "border-arcade-border bg-arcade-bg/70 hover:border-violet-500/50"
                    }`}
                  >
                    <Icon
                      className={`h-5 w-5 ${
                        active ? "text-fuchsia-300" : "text-arcade-muted"
                      }`}
                    />
                    <p className="mt-2 text-xs font-extrabold text-white">
                      {opt.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-arcade-muted">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Core Metadata & Rules */}
          <section className="rounded-2xl border border-arcade-border bg-arcade-surface p-6 space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-violet-200">
              2. Game Metadata &amp; Mechanics
            </h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-violet-200">
                  Game Title *
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditable}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Cosmic Turtle Chaos"
                  className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-violet-200">
                  Version (Semver)
                </label>
                <input
                  type="text"
                  required
                  disabled={!isEditable}
                  value={versionString}
                  onChange={(e) => setVersionString(e.target.value)}
                  placeholder="1.0.0"
                  className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 font-mono text-sm text-white focus:border-violet-500 focus:outline-none disabled:opacity-60"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-violet-200">
                  Short Tagline (Shown on Waiting Room Cards) *
                </label>
                <input
                  type="text"
                  required
                  minLength={10}
                  maxLength={220}
                  disabled={!isEditable}
                  value={shortDescription}
                  onChange={(e) => setShortDescription(e.target.value)}
                  placeholder="Race jet-powered turtles across an anti-gravity spaghetti track."
                  className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-violet-200">
                  Category
                </label>
                <select
                  disabled={!isEditable}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none disabled:opacity-60"
                >
                  {GAME_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-violet-200">
                Full Experience Description
              </label>
              <textarea
                rows={3}
                disabled={!isEditable}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Explain the vibe, absurdity, and why players should upvote it..."
                className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-violet-200">
                Rules &amp; Controls
              </label>
              <textarea
                rows={3}
                disabled={!isEditable}
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                placeholder="Click/tap glowing portals to boost. Survive 30 seconds for max points."
                className="mt-1.5 w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2.5 text-sm text-white focus:border-violet-500 focus:outline-none disabled:opacity-60"
              />
            </div>
          </section>

          {/* 3. Assets & Package / AI Media Graph (Available after draft created) */}
          {mode === "edit" && initialDetail && (
            <section className="rounded-2xl border border-arcade-border bg-arcade-surface p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-violet-200">
                    3. Media Assets &amp; Game Package
                  </h2>
                  <p className="mt-0.5 text-xs text-arcade-muted">
                    Direct presigned uploads to Cloudflare R2 with SHA-256
                    integrity verification.
                  </p>
                </div>

                {gameType !== "ai_media" && (
                  <a
                    href="/api/studio/starter-template"
                    download="mogg-phaser-starter.zip"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-950/50 px-3 py-1.5 text-xs font-bold text-violet-200 hover:bg-violet-900/50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download Phaser Starter ZIP
                  </a>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {/* Thumbnail Uploader */}
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-arcade-border bg-arcade-bg/70 p-4 text-center transition hover:border-violet-500">
                  <ImageIcon className="h-6 w-6 text-violet-400" />
                  <span className="mt-2 text-xs font-bold text-white">
                    Upload Thumbnail
                  </span>
                  <span className="mt-0.5 text-[10px] text-arcade-muted">
                    PNG / JPG / WebP (max 8 MB)
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={!isEditable || !r2Ready || busyAction !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleAssetUpload(f, "thumbnail");
                    }}
                    className="hidden"
                  />
                </label>

                {/* Preview Video Uploader */}
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-arcade-border bg-arcade-bg/70 p-4 text-center transition hover:border-fuchsia-500">
                  <Film className="h-6 w-6 text-fuchsia-400" />
                  <span className="mt-2 text-xs font-bold text-white">
                    Upload Preview Video
                  </span>
                  <span className="mt-0.5 text-[10px] text-arcade-muted">
                    MP4 / WebM (max 120 MB)
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    disabled={!isEditable || !r2Ready || busyAction !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleAssetUpload(f, "preview_video");
                    }}
                    className="hidden"
                  />
                </label>

                {/* Executable Game Package (.zip) */}
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-cyan-500/40 bg-cyan-950/15 p-4 text-center transition hover:border-cyan-400">
                  <FileArchive className="h-6 w-6 text-cyan-400" />
                  <span className="mt-2 text-xs font-bold text-white">
                    Upload Game Package (.zip)
                  </span>
                  <span className="mt-0.5 text-[10px] text-arcade-muted">
                    mogg.manifest.json + Phaser JS
                  </span>
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    disabled={!isEditable || !r2Ready || busyAction !== null}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleAssetUpload(f, "game_package");
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Uploaded Assets Inventory */}
              {assets.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-bold text-violet-200">
                    Registered R2 Assets ({assets.length})
                  </p>
                  <div className="divide-y divide-arcade-border rounded-xl border border-arcade-border bg-arcade-bg">
                    {assets.map((a) => (
                      <div
                        key={a.id}
                        className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">
                            {a.file_name}
                          </p>
                          <p className="font-mono text-[10px] text-arcade-muted">
                            {a.asset_kind} · {(a.byte_size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                        <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                          R2
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* AI Media Outcome Tree Builder */}
              {gameType === "ai_media" && (
                <div className="space-y-3 border-t border-arcade-border pt-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-fuchsia-300">
                        AI Media Interactive Outcome Graph
                      </h3>
                      <p className="text-[11px] text-arcade-muted">
                        Define pre-rendered video clips and branching player
                        choices.
                      </p>
                    </div>
                    {isEditable && (
                      <button
                        type="button"
                        onClick={addOutcomeNode}
                        className="inline-flex items-center gap-1 rounded-xl border border-fuchsia-500/40 bg-fuchsia-950/40 px-3 py-1.5 text-xs font-bold text-fuchsia-200 hover:bg-fuchsia-900/50"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Scene
                      </button>
                    )}
                  </div>

                  {aiMediaGraph.nodes.map((node, idx) => (
                    <div
                      key={node.id}
                      className="space-y-3 rounded-xl border border-arcade-border bg-arcade-bg p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-violet-300">
                          Node ID: {node.id}
                        </span>
                        {isEditable && aiMediaGraph.nodes.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeOutcomeNode(idx)}
                            className="text-red-400 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <input
                          type="text"
                          disabled={!isEditable}
                          value={node.label}
                          onChange={(e) =>
                            updateOutcomeNode(idx, { label: e.target.value })
                          }
                          placeholder="Scene label"
                          className="rounded-lg border border-arcade-border bg-arcade-surface px-3 py-2 text-xs text-white"
                        />
                        <input
                          type="url"
                          disabled={!isEditable}
                          value={node.videoUrl}
                          onChange={(e) =>
                            updateOutcomeNode(idx, { videoUrl: e.target.value })
                          }
                          placeholder="https://.../outcome-clip.mp4"
                          className="rounded-lg border border-arcade-border bg-arcade-surface px-3 py-2 text-xs text-white"
                        />
                      </div>

                      <input
                        type="text"
                        disabled={!isEditable}
                        value={node.prompt}
                        onChange={(e) =>
                          updateOutcomeNode(idx, { prompt: e.target.value })
                        }
                        placeholder="Prompt shown over video..."
                        className="w-full rounded-lg border border-arcade-border bg-arcade-surface px-3 py-2 text-xs text-white"
                      />
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 4. Rights Declaration */}
          <section className="rounded-2xl border border-arcade-border bg-arcade-surface p-6 space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-violet-200">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              Rights &amp; Originality Declaration
            </h2>
            <label className="flex items-start gap-3 text-xs text-arcade-muted">
              <input
                type="checkbox"
                disabled={!isEditable}
                checked={rightsConfirmed}
                onChange={(e) => setRightsConfirmed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-arcade-border bg-arcade-bg accent-violet-500"
              />
              <span>
                I confirm that I own or hold valid rights/licenses to all
                uploaded AI media, sprites, audio, and code in this submission,
                and that this game contains no real-money wagering, malware, or
                unauthorized network exfiltration.
              </span>
            </label>
            <input
              type="text"
              disabled={!isEditable}
              value={rightsNotes}
              onChange={(e) => setRightsNotes(e.target.value)}
              placeholder="Optional license attribution / AI tools used..."
              className="w-full rounded-xl border border-arcade-border bg-arcade-bg px-3.5 py-2 text-xs text-white focus:border-violet-500 focus:outline-none disabled:opacity-60"
            />
          </section>

          {mode === "create" && (
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 rounded-2xl bg-arcade-cta px-6 py-3 text-sm font-extrabold text-white shadow-neon transition hover:opacity-95 disabled:opacity-60"
              >
                {busyAction === "create" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Creating Draft...
                  </>
                ) : (
                  <>
                    <Upload className="h-4 w-4" />
                    Create Draft &amp; Upload Assets
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Right Column: Validation Report & State Transition Timeline */}
        <div className="space-y-6 lg:col-span-4">
          {/* Validation Report Card */}
          <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-violet-200">
              Automated Validation Report
            </h3>
            {validationReport ? (
              <div className="mt-3 space-y-2.5">
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-bold ${
                    validationReport.passed
                      ? "bg-emerald-950/50 text-emerald-300 ring-1 ring-emerald-500/40"
                      : "bg-red-950/50 text-red-300 ring-1 ring-red-500/40"
                  }`}
                >
                  {validationReport.passed
                    ? "PASSED — Ready for Waiting Room"
                    : `FAILED — ${validationReport.errors.length} issue(s)`}
                </div>

                {validationReport.checks.map((chk) => (
                  <div
                    key={chk.code}
                    className="rounded-xl border border-arcade-border bg-arcade-bg p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{chk.label}</span>
                      <span
                        className={
                          chk.passed
                            ? "font-mono text-[10px] font-bold text-emerald-400"
                            : "font-mono text-[10px] font-bold text-red-400"
                        }
                      >
                        {chk.passed ? "PASS" : "FAIL"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-arcade-muted">
                      {chk.detail}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-arcade-muted">
                Submit your draft to run automated archive safety, manifest
                schema, and static sandbox isolation checks.
              </p>
            )}
          </div>

          {/* Immutable State Transition Audit Timeline */}
          {initialDetail && (
            <div className="rounded-2xl border border-arcade-border bg-arcade-surface p-5">
              <h3 className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-violet-200">
                <Clock className="h-4 w-4 text-cyan-400" />
                Lifecycle Transition Log
              </h3>
              <div className="mt-3 space-y-2.5">
                {initialDetail.transitions.map((t) => (
                  <div
                    key={t.id}
                    className="rounded-xl border border-arcade-border/80 bg-arcade-bg p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-bold text-fuchsia-300">
                        {t.from_state ? `${t.from_state} → ` : ""}
                        {t.to_state}
                      </span>
                      <span className="text-[10px] text-arcade-muted">
                        {new Date(t.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    {t.reason && (
                      <p className="mt-1 text-[11px] text-arcade-muted">
                        {t.reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </form>

      <StudioPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={title}
        gameType={gameType}
        aiMediaGraph={aiMediaGraph}
        phaserEntryCode={localPhaserCode}
      />
    </div>
  );
}
