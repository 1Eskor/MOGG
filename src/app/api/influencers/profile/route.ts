import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/services/auth.service";
import { upsertInfluencerProfile } from "@/services/influencers.service";

export async function POST(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (session.user.is_suspended) {
    return NextResponse.json({ error: "Account suspended." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  try {
    const profile = await upsertInfluencerProfile(session.user.id, body);
    return NextResponse.json({ profile }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save profile." },
      { status: 400 }
    );
  }
}
