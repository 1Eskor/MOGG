import { NextResponse } from "next/server";
import { getCurrentSessionUser, isStaffRole } from "@/services/auth.service";
import {
  createInfluencerCampaign,
  listActiveInfluencersAndCampaigns,
} from "@/services/influencers.service";

export async function GET() {
  const data = await listActiveInfluencersAndCampaigns();
  return NextResponse.json(data);
}

export async function POST(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (session.user.is_suspended) {
    return NextResponse.json({ error: "Account suspended." }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const targetInfluencerId =
    isStaffRole(session.user.role) && typeof body.influencerUserId === "string"
      ? body.influencerUserId
      : session.user.id;

  try {
    const created = await createInfluencerCampaign(
      targetInfluencerId,
      session.user.id,
      body
    );
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to create campaign.",
      },
      { status: 400 }
    );
  }
}
