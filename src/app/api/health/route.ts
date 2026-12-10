import { NextResponse } from "next/server";
import { getEnvHealthStatus } from "@/lib/env";

export async function GET() {
  const health = getEnvHealthStatus();
  return NextResponse.json({
    platform: "MOGG AI",
    version: "0.1.0",
    phase: 1,
    ...health,
  });
}
