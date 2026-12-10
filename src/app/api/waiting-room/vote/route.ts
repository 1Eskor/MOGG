import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentSessionUser } from "@/services/auth.service";
import {
  castSubmissionVote,
  hashIdentifier,
} from "@/services/voting.service";

const voteBodySchema = z.object({
  submissionId: z.string().uuid(),
});

export async function POST(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json(
      { error: "Sign in to upvote games in the Waiting Room." },
      { status: 401 }
    );
  }
  if (session.user.is_suspended) {
    return NextResponse.json(
      { error: "Suspended accounts cannot cast votes." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = voteBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Valid submissionId is required." },
      { status: 400 }
    );
  }

  const forwarded = request.headers.get("x-forwarded-for") ?? "local";
  const clientIp = forwarded.split(",")[0]?.trim() || "local";
  const userAgent = request.headers.get("user-agent") ?? "unknown";

  try {
    const result = await castSubmissionVote({
      userId: session.user.id,
      userCreatedAt: session.user.created_at,
      submissionId: parsed.data.submissionId,
      ipHash: hashIdentifier(`ip:${clientIp}`),
      deviceHash: hashIdentifier(`ua:${userAgent}`),
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Could not cast vote.";
    const status = msg.includes("already upvoted") ? 409 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
