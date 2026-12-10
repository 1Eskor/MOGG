import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionUser, isStaffRole } from "@/services/auth.service";
import {
  archiveSlot,
  getAdminSlotBoard,
  promoteSubmissionToSlot,
  runScheduledRotationSweep,
} from "@/services/slots.service";

const promoteSchema = z.object({
  submissionId: z.string().uuid(),
  slotNumber: z.number().int().min(1).max(100),
  slotKind: z.enum(["standard", "featured_hero", "influencer_exclusive"]),
  durationDays: z.number().int().min(1).max(365).nullable().optional(),
  isManualOverride: z.boolean().optional(),
  rotationNotes: z.string().max(400).optional(),
});

const archiveSchema = z.object({
  slotId: z.string().uuid(),
  reason: z.string().min(3).max(400),
});

export async function GET() {
  const session = await getCurrentSessionUser();
  if (!session || !isStaffRole(session.user.role)) {
    return NextResponse.json({ error: "Staff clearance required." }, { status: 403 });
  }
  const board = await getAdminSlotBoard();
  return NextResponse.json(board);
}

export async function POST(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session || !isStaffRole(session.user.role)) {
    return NextResponse.json({ error: "Staff clearance required." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = promoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid slot assignment." },
      { status: 400 }
    );
  }

  try {
    const result = await promoteSubmissionToSlot({
      actorId: session.user.id,
      actorRole: session.user.role,
      ...parsed.data,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Slot promotion failed." },
      { status: 400 }
    );
  }
}

export async function DELETE(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session || !isStaffRole(session.user.role)) {
    return NextResponse.json({ error: "Staff clearance required." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const parsed = archiveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Provide slotId and archival reason." },
      { status: 400 }
    );
  }

  try {
    const result = await archiveSlot({
      actorId: session.user.id,
      actorRole: session.user.role,
      ...parsed.data,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Archive failed." },
      { status: 400 }
    );
  }
}

export async function PATCH() {
  const session = await getCurrentSessionUser();
  if (!session || !isStaffRole(session.user.role)) {
    return NextResponse.json({ error: "Staff clearance required." }, { status: 403 });
  }

  try {
    const summary = await runScheduledRotationSweep({
      actorId: session.user.id,
      actorRole: session.user.role,
    });
    return NextResponse.json(summary);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Rotation sweep failed." },
      { status: 500 }
    );
  }
}
