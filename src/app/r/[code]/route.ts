import { NextResponse } from "next/server";
import { trackReferralClick } from "@/services/influencers.service";
import { hashIdentifier } from "@/services/voting.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const origin = new URL(request.url).origin;

  const forwarded = request.headers.get("x-forwarded-for") ?? "local";
  const ip = forwarded.split(",")[0]?.trim() || "local";
  const ua = request.headers.get("user-agent") ?? "unknown";
  const visitorHash = hashIdentifier(`ref:${ip}:${ua}`);

  const tracked = await trackReferralClick({ code, visitorHash });

  if (!tracked) {
    return NextResponse.redirect(`${origin}/collabs`);
  }

  const response = NextResponse.redirect(
    `${origin}/collabs/${tracked.campaignSlug}?ref=${encodeURIComponent(code)}`
  );

  response.cookies.set(
    "mogg_ref",
    JSON.stringify({ referralId: tracked.referralId, code }),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 7, // 7-day attribution window
      path: "/",
    }
  );

  return response;
}
