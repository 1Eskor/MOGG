import type { Metadata } from "next";
import "./globals.css";
import { getEnvHealthStatus } from "@/lib/env";
import { getCurrentSessionUser } from "@/services/auth.service";
import { getLobbyOverview } from "@/services/platform.service";
import { SidebarNav } from "@/components/arcade/SidebarNav";
import { TopBar } from "@/components/arcade/TopBar";
import { EnvSetupBanner } from "@/components/arcade/EnvSetupBanner";

export const metadata: Metadata = {
  title: "MOGG AI — Crowdsourced Free-to-Play Arcade",
  description:
    "Submit absurd, original AI, coded, and hybrid games. Vote in the Waiting Room and compete for limited Main Platform slots.",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [health, session, lobbySummary] = await Promise.all([
    Promise.resolve(getEnvHealthStatus()),
    getCurrentSessionUser(),
    getLobbyOverview(),
  ]);

  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-arcade-bg bg-arcade-glow text-white antialiased">
        <div className="flex min-h-screen">
          <SidebarNav
            userRole={session?.user.role ?? null}
            occupiedSlots={lobbySummary.occupiedSlotsCount}
            maxSlots={lobbySummary.maxActiveSlots}
          />

          <div className="flex min-w-0 flex-1 flex-col">
            <TopBar session={session} />

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-8">
              <EnvSetupBanner health={health} />
              {children}
            </main>

            <footer className="border-t border-arcade-border/60 px-4 py-5 text-center text-xs text-arcade-muted md:px-8">
              <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 sm:flex-row">
                <p>
                  <strong className="text-white">MOGG AI</strong> · Crowdsourced
                  Original Game Arcade
                </p>
                <p>
                  Free-to-play entertainment only · Reputation &amp; Arcade
                  Points are non-purchasable, non-transferable, and hold no cash
                  value.
                </p>
              </div>
            </footer>
          </div>
        </div>
      </body>
    </html>
  );
}
