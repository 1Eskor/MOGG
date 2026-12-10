import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/services/auth.service";
import { registerUploadedAsset } from "@/services/submissions.service";

export async function POST(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const asset = await registerUploadedAsset(session.user.id, body);
    return NextResponse.json({ asset }, { status: 201 });
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Failed to register asset.";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
