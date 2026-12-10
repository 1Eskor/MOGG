export interface MoggBridgeMessage {
  source: "MOGG_GAME_SANDBOX";
  nonce: string;
  type: "MOGG_READY" | "MOGG_SCORE" | "MOGG_EVENT" | "MOGG_COMPLETE" | "MOGG_ERROR";
  payload?: Record<string, unknown>;
  timestamp: number;
}

/**
 * Generates an isolated HTML document intended strictly for
 * `<iframe sandbox="allow-scripts">` (opaque origin, no cookies, no parent DOM,
 * `connect-src 'none'` blocking all external network calls).
 */
export function buildPhaserSandboxHtml(params: {
  title: string;
  entryJsCode: string;
  nonce: string;
  r2PublicBaseUrl?: string;
}): string {
  const safeTitle = params.title.replace(/[<>&"']/g, "");
  const r2Origin = params.r2PublicBaseUrl
    ? params.r2PublicBaseUrl.replace(/\/+$/, "")
    : "";

  const csp = [
    "default-src 'none'",
    "script-src 'unsafe-inline' blob: https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js",
    `img-src data: blob: ${r2Origin}`.trim(),
    `media-src blob: ${r2Origin}`.trim(),
    "style-src 'unsafe-inline'",
    "connect-src 'none'",
    "frame-ancestors 'none'",
  ].join("; ");

  const escapedEntry = params.entryJsCode.replace(/<\/script>/gi, "<\\/script>");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle} — MOGG AI Isolated Runtime</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #0B0719;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: system-ui, sans-serif;
      color: #F8F7FF;
    }
    canvas {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
    }
  </style>
  <script>
    (function () {
      const NONCE = ${JSON.stringify(params.nonce)};
      function emit(type, payload) {
        try {
          window.parent.postMessage(
            {
              source: "MOGG_GAME_SANDBOX",
              nonce: NONCE,
              type,
              payload: payload || {},
              timestamp: Date.now()
            },
            "*"
          );
        } catch (_) {}
      }

      window.MoggSDK = Object.freeze({
        version: "1.0.0",
        ready: function () { emit("MOGG_READY", {}); },
        reportScore: function (score) { emit("MOGG_SCORE", { score: Number(score) || 0 }); },
        emitEvent: function (name, data) { emit("MOGG_EVENT", { name: String(name), data: data || {} }); },
        complete: function (summary) { emit("MOGG_COMPLETE", summary || {}); }
      });

      window.addEventListener("error", function (event) {
        emit("MOGG_ERROR", { message: event.message || "Runtime error" });
      });
    })();
  </script>
  <script src="https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js" crossorigin="anonymous"></script>
</head>
<body>
  <script>
${escapedEntry}
  </script>
</body>
</html>`;
}
