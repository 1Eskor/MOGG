import JSZip from "jszip";
import { runtimeManifestSchema } from "@/lib/validation/schemas";
import {
  aiMediaGraphSchema,
  type AiMediaGraph,
} from "@/lib/validation/submissions";
import type { GameType, RuntimeManifest } from "@/types/database";

export interface ValidationCheckItem {
  code: string;
  label: string;
  passed: boolean;
  detail: string;
}

export interface ValidationReport {
  passed: boolean;
  gameType: GameType;
  checks: ValidationCheckItem[];
  errors: string[];
  warnings: string[];
  fileCount: number;
  totalUncompressedBytes: number;
  entryFile: string | null;
  manifest: RuntimeManifest | null;
  scannedAt: string;
}

const MAX_UNCOMPRESSED_BUNDLE_BYTES = 50 * 1024 * 1024; // 50 MB
const MAX_ARCHIVE_FILES = 250;

const FORBIDDEN_EXTENSIONS = new Set([
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".sh",
  ".bash",
  ".bat",
  ".cmd",
  ".ps1",
  ".msi",
  ".dmg",
  ".pkg",
  ".app",
  ".php",
  ".py",
  ".rb",
  ".cs",
  ".wasm",
  ".zip",
  ".tar",
  ".gz",
]);

const FORBIDDEN_JS_PATTERNS: Array<{ code: string; regex: RegExp; reason: string }> = [
  {
    code: "NO_COOKIES",
    regex: /\bdocument\s*\.\s*cookie\b/,
    reason: "Accessing document.cookie is prohibited in the isolated runtime.",
  },
  {
    code: "NO_PARENT_DOM",
    regex: /\bwindow\s*\.\s*(parent|top)\s*\.\s*(document|localStorage|sessionStorage)\b/,
    reason: "Accessing parent or top window DOM/storage is prohibited.",
  },
  {
    code: "NO_NETWORK_FETCH",
    regex: /\bfetch\s*\(/,
    reason: "External network requests via fetch() are prohibited.",
  },
  {
    code: "NO_XHR",
    regex: /\bnew\s+XMLHttpRequest\b|\bXMLHttpRequest\b/,
    reason: "XMLHttpRequest is prohibited in the sandboxed runtime.",
  },
  {
    code: "NO_WEBSOCKET",
    regex: /\bnew\s+WebSocket\b|\bEventSource\b/,
    reason: "WebSocket and EventSource network connections are prohibited.",
  },
  {
    code: "NO_BEACON",
    regex: /\bnavigator\s*\.\s*sendBeacon\b/,
    reason: "navigator.sendBeacon is prohibited.",
  },
  {
    code: "NO_EVAL",
    regex: /\beval\s*\(|\bnew\s+Function\s*\(/,
    reason: "Dynamic code execution via eval() or new Function() is prohibited.",
  },
];

function getFileExtension(filePath: string): string {
  const lower = filePath.toLowerCase();
  const lastDot = lower.lastIndexOf(".");
  return lastDot >= 0 ? lower.slice(lastDot) : "";
}

export function scanJavaScriptSource(
  filePath: string,
  source: string
): Array<{ filePath: string; code: string; reason: string }> {
  const findings: Array<{ filePath: string; code: string; reason: string }> = [];
  for (const rule of FORBIDDEN_JS_PATTERNS) {
    if (rule.regex.test(source)) {
      findings.push({
        filePath,
        code: rule.code,
        reason: `${filePath}: ${rule.reason}`,
      });
    }
  }
  return findings;
}

export async function validateGamePackageZip(
  zipBuffer: Buffer | Uint8Array | ArrayBuffer,
  expectedGameType: Exclude<GameType, "ai_media">
): Promise<ValidationReport> {
  const checks: ValidationCheckItem[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  let manifest: RuntimeManifest | null = null;
  let entryFile: string | null = null;
  let totalUncompressedBytes = 0;
  let fileCount = 0;

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(zipBuffer);
    checks.push({
      code: "ZIP_PARSE",
      label: "Archive Integrity",
      passed: true,
      detail: "ZIP archive parsed cleanly.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Corrupted ZIP archive.";
    errors.push(`Failed to read ZIP archive: ${msg}`);
    checks.push({
      code: "ZIP_PARSE",
      label: "Archive Integrity",
      passed: false,
      detail: msg,
    });
    return {
      passed: false,
      gameType: expectedGameType,
      checks,
      errors,
      warnings,
      fileCount: 0,
      totalUncompressedBytes: 0,
      entryFile: null,
      manifest: null,
      scannedAt: new Date().toISOString(),
    };
  }

  const fileEntries = Object.values(zip.files).filter((f) => !f.dir);
  fileCount = fileEntries.length;

  // 1. File count & path traversal / extension safety
  let pathsSafe = true;
  let extensionsSafe = true;

  if (fileCount === 0) {
    errors.push("ZIP package is empty.");
    pathsSafe = false;
  }
  if (fileCount > MAX_ARCHIVE_FILES) {
    errors.push(
      `Package contains ${fileCount} files, exceeding the ${MAX_ARCHIVE_FILES}-file limit.`
    );
  }

  const jsFilesToScan: JSZip.JSZipObject[] = [];

  for (const entry of fileEntries) {
    const rawName =
      (entry as unknown as { unsafeOriginalName?: string })
        .unsafeOriginalName ?? entry.name;
    const name = entry.name;
    if (
      rawName.includes("..") ||
      rawName.startsWith("/") ||
      rawName.startsWith("\\") ||
      rawName.includes("\\") ||
      name.includes("..") ||
      name.startsWith("/") ||
      name.startsWith("\\") ||
      name.includes("\\")
    ) {
      pathsSafe = false;
      errors.push(`Unsafe path detected in archive: "${rawName}".`);
      continue;
    }

    const ext = getFileExtension(name);
    if (FORBIDDEN_EXTENSIONS.has(ext)) {
      extensionsSafe = false;
      errors.push(
        `Forbidden file type "${ext}" detected (${name}). Native executables, scripts, and nested archives are not permitted.`
      );
    }

    const bytes = await entry.async("uint8array");
    totalUncompressedBytes += bytes.byteLength;

    if (ext === ".js" || ext === ".mjs" || ext === ".cjs") {
      jsFilesToScan.push(entry);
    }
  }

  checks.push({
    code: "PATH_SAFETY",
    label: "Path Traversal & Structure",
    passed: pathsSafe,
    detail: pathsSafe
      ? `${fileCount} relative paths verified.`
      : "Unsafe or empty archive paths detected.",
  });

  checks.push({
    code: "EXTENSION_POLICY",
    label: "Allowed File Types",
    passed: extensionsSafe,
    detail: extensionsSafe
      ? "No executable or disallowed file extensions found."
      : "Disallowed binary or executable files detected.",
  });

  const sizeOk = totalUncompressedBytes <= MAX_UNCOMPRESSED_BUNDLE_BYTES;
  if (!sizeOk) {
    errors.push(
      `Uncompressed bundle size (${(totalUncompressedBytes / (1024 * 1024)).toFixed(2)} MB) exceeds the 50 MB limit.`
    );
  }
  checks.push({
    code: "BUNDLE_SIZE",
    label: "Resource & Bundle Size Cap",
    passed: sizeOk,
    detail: `${(totalUncompressedBytes / 1024).toFixed(1)} KB uncompressed (max 50 MB).`,
  });

  // 2. Runtime manifest validation
  const manifestFile = zip.file("mogg.manifest.json");
  if (!manifestFile) {
    errors.push("Missing required mogg.manifest.json at archive root.");
    checks.push({
      code: "MANIFEST_SCHEMA",
      label: "Runtime Manifest (mogg.manifest.json)",
      passed: false,
      detail: "mogg.manifest.json was not found at the root of the ZIP.",
    });
  } else {
    try {
      const rawJson = JSON.parse(await manifestFile.async("string"));
      const parsed = runtimeManifestSchema.safeParse(rawJson);
      if (!parsed.success) {
        const issues = parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; ");
        errors.push(`Invalid mogg.manifest.json: ${issues}`);
        checks.push({
          code: "MANIFEST_SCHEMA",
          label: "Runtime Manifest (mogg.manifest.json)",
          passed: false,
          detail: issues,
        });
      } else {
        manifest = parsed.data;
        entryFile = manifest.runtime.entry;

        if (manifest.gameType !== expectedGameType) {
          warnings.push(
            `Manifest gameType ("${manifest.gameType}") differs from selected submission type ("${expectedGameType}").`
          );
        }

        const entryExists = Boolean(zip.file(manifest.runtime.entry));
        if (!entryExists) {
          errors.push(
            `Declared entry file "${manifest.runtime.entry}" does not exist in archive.`
          );
        }

        checks.push({
          code: "MANIFEST_SCHEMA",
          label: "Runtime Manifest (mogg.manifest.json)",
          passed: entryExists,
          detail: entryExists
            ? `Engine ${manifest.runtime.engine}@${manifest.runtime.version}, entry ${manifest.runtime.entry}.`
            : `Missing entry file ${manifest.runtime.entry}.`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Invalid JSON syntax.";
      errors.push(`Failed to parse mogg.manifest.json: ${msg}`);
      checks.push({
        code: "MANIFEST_SCHEMA",
        label: "Runtime Manifest (mogg.manifest.json)",
        passed: false,
        detail: msg,
      });
    }
  }

  // 3. Static JavaScript sandbox security scan
  let securityClean = true;
  for (const jsFile of jsFilesToScan) {
    const source = await jsFile.async("string");
    const findings = scanJavaScriptSource(jsFile.name, source);
    if (findings.length > 0) {
      securityClean = false;
      for (const f of findings) {
        errors.push(f.reason);
      }
    }
  }

  checks.push({
    code: "STATIC_SANDBOX_SCAN",
    label: "Sandbox API & Network Isolation Scan",
    passed: securityClean,
    detail: securityClean
      ? `Scanned ${jsFilesToScan.length} JS file(s): no restricted network or DOM APIs detected.`
      : "Restricted network, cookie, parent DOM, or eval APIs detected.",
  });

  return {
    passed: errors.length === 0,
    gameType: expectedGameType,
    checks,
    errors,
    warnings,
    fileCount,
    totalUncompressedBytes,
    entryFile,
    manifest,
    scannedAt: new Date().toISOString(),
  };
}

export function validateAiMediaSubmission(rawGraph: unknown): ValidationReport {
  const checks: ValidationCheckItem[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];

  const parsed = aiMediaGraphSchema.safeParse(rawGraph);
  if (!parsed.success) {
    const msg = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    errors.push(`Invalid AI Media outcome graph: ${msg}`);
    checks.push({
      code: "MEDIA_GRAPH_SCHEMA",
      label: "AI Media Outcome Graph",
      passed: false,
      detail: msg,
    });

    return {
      passed: false,
      gameType: "ai_media",
      checks,
      errors,
      warnings,
      fileCount: 0,
      totalUncompressedBytes: 0,
      entryFile: "mogg-media-tree",
      manifest: null,
      scannedAt: new Date().toISOString(),
    };
  }

  const graph: AiMediaGraph = parsed.data;
  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  const hasStart = nodeIds.has(graph.startNodeId);
  if (!hasStart) {
    errors.push(
      `Start node "${graph.startNodeId}" does not exist in outcomes list.`
    );
  }

  let linksValid = true;
  for (const node of graph.nodes) {
    for (const choice of node.choices) {
      if (!nodeIds.has(choice.nextNodeId)) {
        linksValid = false;
        errors.push(
          `Node "${node.id}" choice "${choice.label}" points to missing node "${choice.nextNodeId}".`
        );
      }
    }
  }

  checks.push({
    code: "MEDIA_GRAPH_SCHEMA",
    label: "AI Media Outcome Graph",
    passed: hasStart && linksValid,
    detail:
      hasStart && linksValid
        ? `${graph.nodes.length} outcome clip(s) linked cleanly.`
        : "Broken start node or choice references.",
  });

  const manifest: RuntimeManifest = {
    schemaVersion: "1.0",
    gameType: "ai_media",
    runtime: {
      engine: "mogg-media-tree",
      version: "1.0.0",
      entry: "outcomes.json",
      viewport: { width: 1280, height: 720 },
    },
    capabilities: {
      audio: true,
      pointer: true,
      keyboard: false,
      gamepad: false,
    },
    limits: {
      maxBundleBytes: 10 * 1024 * 1024,
      maxMemoryMB: 128,
      maxSessionMinutes: 20,
    },
    assets: graph.nodes.map((n) => ({ path: n.videoUrl })),
  };

  return {
    passed: errors.length === 0,
    gameType: "ai_media",
    checks,
    errors,
    warnings,
    fileCount: graph.nodes.length,
    totalUncompressedBytes: 0,
    entryFile: "outcomes.json",
    manifest,
    scannedAt: new Date().toISOString(),
  };
}

/**
 * Builds a valid, ready-to-upload Phaser 3 starter ZIP archive containing
 * mogg.manifest.json and index.js wired to the MOGG AI isolated MoggSDK bridge.
 */
export async function buildPhaserStarterTemplateZip(): Promise<Uint8Array> {
  const zip = new JSZip();

  const manifest: RuntimeManifest = {
    schemaVersion: "1.0",
    gameType: "coded",
    runtime: {
      engine: "phaser",
      version: "3.80.1",
      entry: "index.js",
      viewport: { width: 960, height: 540 },
    },
    capabilities: {
      audio: true,
      pointer: true,
      keyboard: true,
      gamepad: false,
    },
    limits: {
      maxBundleBytes: 10 * 1024 * 1024,
      maxMemoryMB: 256,
      maxSessionMinutes: 15,
    },
    assets: [],
  };

  const gameCode = `// MOGG AI — Phaser 3 Isolated Runtime Starter ("Cosmic Turtle Dash")
// Communicate with MOGG AI exclusively through window.MoggSDK.

(function () {
  const sdk = window.MoggSDK || {
    ready: () => {},
    reportScore: () => {},
    complete: () => {},
  };

  let score = 0;
  let timeLeft = 15;
  let scoreText;
  let timerText;

  const config = {
    type: Phaser.AUTO,
    width: 960,
    height: 540,
    backgroundColor: "#0B0719",
    scene: {
      create() {
        this.add
          .text(480, 44, "COSMIC TURTLE DASH", {
            fontSize: "28px",
            fontStyle: "bold",
            color: "#F0ABFC",
          })
          .setOrigin(0.5);

        scoreText = this.add.text(24, 24, "Score: 0", {
          fontSize: "20px",
          color: "#22D3EE",
        });

        timerText = this.add.text(800, 24, "Time: 15s", {
          fontSize: "20px",
          color: "#FDE047",
        });

        const target = this.add
          .circle(480, 290, 44, 0x8b5cf6)
          .setInteractive({ useHandCursor: true });

        target.on("pointerdown", () => {
          if (timeLeft <= 0) return;
          score += 10;
          scoreText.setText("Score: " + score);
          sdk.reportScore(score);
          target.setPosition(
            Phaser.Math.Between(90, 870),
            Phaser.Math.Between(120, 460)
          );
        });

        this.time.addEvent({
          delay: 1000,
          repeat: 14,
          callback: () => {
            timeLeft -= 1;
            timerText.setText("Time: " + timeLeft + "s");
            if (timeLeft <= 0) {
              sdk.complete({ finalScore: score });
            }
          },
        });

        sdk.ready();
      },
    },
  };

  new Phaser.Game(config);
})();
`;

  zip.file("mogg.manifest.json", JSON.stringify(manifest, null, 2));
  zip.file("index.js", gameCode);

  return zip.generateAsync({ type: "uint8array" });
}
