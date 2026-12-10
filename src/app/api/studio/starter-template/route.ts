import { NextResponse } from "next/server";
import { buildPhaserStarterTemplateZip } from "@/services/validator.service";

export async function GET() {
  const zipBytes = await buildPhaserStarterTemplateZip();
  return new NextResponse(Buffer.from(zipBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="mogg-phaser-starter.zip"',
      "Cache-Control": "public, max-age=3600",
    },
  });
}
