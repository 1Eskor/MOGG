import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/services/auth.service";
import { updatePlatformSettings } from "@/services/admin.service";

export async function PATCH(request: Request) {
  const session = await getCurrentSessionUser();
  if (!session || session.user.role !== "admin") {
    return NextResponse.json({ error: "Admin role required." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  try {
    const result = await updatePlatformSettings(
      session.user.id,
      session.user.role,
      body
    );
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update settings." },
      { status: 400 }
    );
  }
}
