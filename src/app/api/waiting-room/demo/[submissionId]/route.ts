import { NextResponse } from "next/server";
import JSZip from "jszip";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getCurrentSessionUser } from "@/services/auth.service";
import { createPresignedAssetDownload } from "@/services/storage.service";
import type { AiMediaGraph } from "@/lib/validation/submissions";
import type { GameType } from "@/types/database";

export async function GET(
  _request: Request,
  context: { params: Promise<{ submissionId: string }> }
) {
  const { submissionId } = await context.params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase not configured." },
      { status: 503 }
    );
  }

  const { data: sub, error } = await supabase
    .from("game_submissions")
    .select(
      `
      id, state, game_id, version_id,
      game:games(id, title, game_type),
      version:game_versions(id, entry_file, runtime_manifest, package_asset:game_assets!game_versions_package_asset_id_fkey(r2_key))
    `
    )
    .eq("id", submissionId)
    .in("state", ["PENDING", "APPROVED", "FEATURED"])
    .maybeSingle();

  if (error || !sub || !sub.game || !sub.version) {
    return NextResponse.json(
      { error: "Playable demo not found or not currently public." },
      { status: 404 }
    );
  }

  const game = sub.game as unknown as {
    id: string;
    title: string;
    game_type: GameType;
  };
  const version = sub.version as unknown as {
    id: string;
    entry_file: string;
    runtime_manifest: Record<string, unknown>;
    package_asset: { r2_key?: string } | null;
  };

  // Record demo session start
  const session = await getCurrentSessionUser();
  await supabase.from("game_sessions").insert({
    game_id: game.id,
    version_id: version.id,
    player_id: session?.user.id ?? null,
    context: "waiting_room_demo",
  });

  if (game.game_type === "ai_media") {
    const graph = (version.runtime_manifest?.aiMediaGraph ??
      null) as AiMediaGraph | null;
    return NextResponse.json({
      title: game.title,
      gameType: game.game_type,
      aiMediaGraph: graph,
    });
  }

  if (!version.package_asset?.r2_key) {
    return NextResponse.json(
      { error: "No executable game package attached to this demo." },
      { status: 404 }
    );
  }

  try {
    const signedUrl = await createPresignedAssetDownload(
      version.package_asset.r2_key,
      120
    );
    const pkgRes = await fetch(signedUrl);
    if (!pkgRes.ok) {
      throw new Error(`Storage returned HTTP ${pkgRes.status}`);
    }
    const zip = await JSZip.loadAsync(await pkgRes.arrayBuffer());
    const entry = zip.file(version.entry_file || "index.js");
    if (!entry) {
      return NextResponse.json(
        { error: "Declared entry file missing inside game bundle." },
        { status: 422 }
      );
    }
    const entryJsCode = await entry.async("string");
    return NextResponse.json({
      title: game.title,
      gameType: game.game_type,
      phaserEntryCode: entryJsCode,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load demo package from R2.",
      },
      { status: 500 }
    );
  }
}
