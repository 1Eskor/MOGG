import { NextResponse } from "next/server";
import { isR2Configured } from "@/lib/env";
import { presignedUploadRequestSchema } from "@/lib/validation/schemas";
import { getCurrentSessionUser } from "@/services/auth.service";
import { createPresignedAssetUpload } from "@/services/storage.service";

export async function POST(request: Request) {
  if (!isR2Configured()) {
    return NextResponse.json(
      {
        error:
          "Cloudflare R2 credentials are not configured yet in .env.local.",
      },
      { status: 503 }
    );
  }

  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required to upload assets." },
      { status: 401 }
    );
  }

  if (session.user.is_suspended) {
    return NextResponse.json(
      { error: "Suspended accounts cannot upload assets." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = presignedUploadRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid upload parameters.",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 }
    );
  }

  try {
    const presigned = await createPresignedAssetUpload({
      ...parsed.data,
      uploaderId: session.user.id,
    });
    return NextResponse.json(presigned);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to generate upload URL.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
