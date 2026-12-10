import { NextResponse } from "next/server";
import { getCurrentSessionUser, isStaffRole } from "@/services/auth.service";
import { submitModerationReview } from "@/services/admin.service";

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

  try {
    const result = await submitModerationReview(
      session.user.id,
      session.user.role,
      body
    );
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Moderation review failed." },
      { status: 400 }
    );
  }
}
