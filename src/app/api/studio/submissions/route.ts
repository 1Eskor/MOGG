import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/services/auth.service";
import {
  createGameDraft,
  listCreatorSubmissions,
} from "@/services/submissions.service";

export async function GET() {
  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const items = await listCreatorSubmissions(session.user.id);
  return NextResponse.json({ submissions: items });
}

export async function POST(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json(
      { error: "Sign in to create a game submission." },
      { status: 401 }
    );
  }
  if (session.user.is_suspended) {
    return NextResponse.json(
      { error: "Suspended accounts cannot create submissions." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const created = await createGameDraft(
      session.user.id,
      session.user.role,
      body
    );
    return NextResponse.json(created, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to create draft.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
