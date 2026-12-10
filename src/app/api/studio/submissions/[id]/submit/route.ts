import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/services/auth.service";
import {
  reopenRejectedSubmission,
  submitDraftForValidation,
} from "@/services/submissions.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (session.user.is_suspended) {
    return NextResponse.json(
      { error: "Suspended accounts cannot submit games." },
      { status: 403 }
    );
  }

  const { id } = await context.params;
  let action = "submit";
  try {
    const body = (await request.json()) as { action?: string };
    if (body?.action === "reopen") action = "reopen";
  } catch {
    // Empty body defaults to submit
  }

  try {
    if (action === "reopen") {
      const result = await reopenRejectedSubmission(
        session.user.id,
        session.user.role,
        id
      );
      return NextResponse.json(result);
    }

    const result = await submitDraftForValidation(
      session.user.id,
      session.user.role,
      id
    );
    return NextResponse.json(result);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Submission validation failed.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
