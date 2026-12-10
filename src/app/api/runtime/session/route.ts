import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionUser } from "@/services/auth.service";
import {
  recordSessionHeartbeat,
  startArcadeSession,
} from "@/services/runtime.service";

const startSchema = z.object({
  action: z.literal("start"),
  gameId: z.string().uuid(),
  versionId: z.string().uuid().nullable().optional(),
  slotId: z.string().uuid().nullable().optional(),
  referralId: z.string().uuid().nullable().optional(),
  context: z
    .enum([
      "studio_preview",
      "waiting_room_demo",
      "main_platform",
      "collab_page",
    ])
    .default("main_platform"),
});

const heartbeatSchema = z.object({
  action: z.literal("heartbeat"),
  sessionId: z.string().uuid(),
  durationSeconds: z.number().int().min(0).max(3600),
  completed: z.boolean().optional(),
  score: z.number().optional(),
});

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const session = await getCurrentSessionUser();

  const startParsed = startSchema.safeParse(body);
  if (startParsed.success) {
    try {
      const result = await startArcadeSession({
        ...startParsed.data,
        playerId: session?.user.id ?? null,
      });
      return NextResponse.json(result, { status: 201 });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to start session" },
        { status: 400 }
      );
    }
  }

  const hbParsed = heartbeatSchema.safeParse(body);
  if (hbParsed.success) {
    const result = await recordSessionHeartbeat({
      ...hbParsed.data,
      playerId: session?.user.id ?? null,
    });
    return NextResponse.json(result);
  }

  return NextResponse.json(
    { error: "Invalid session action payload." },
    { status: 400 }
  );
}
