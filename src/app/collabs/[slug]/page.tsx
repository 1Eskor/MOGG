import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  FileCheck2,
  Link2,
  Sparkles,
} from "lucide-react";
import { getBrandedCollabBySlug } from "@/services/influencers.service";
import { ArcadeGamePlayerClient } from "@/components/runtime/ArcadeGamePlayerClient";

export default async function BrandedCollabPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const collab = await getBrandedCollabBySlug(slug);

  if (!collab) {
    notFound();
  }

  // Read optional mogg_ref attribution cookie set by /r/[code]
  const cookieStore = await cookies();
  let attributedReferralId: string | null = collab.campaign.referralId;
  const rawRefCookie = cookieStore.get("mogg_ref")?.value;
  if (rawRefCookie) {
    try {
      const parsed = JSON.parse(rawRefCookie) as { referralId?: string };
      if (parsed.referralId) {
        attributedReferralId = parsed.referralId;
      }
    } catch {
      // Fall back to campaign primary referralId
    }
  }

  return (
    <div className="space-y-8">
      <Link
        href="/collabs"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Collaborations
      </Link>

      {/* Branded Influencer Hero */}
      <section
        className="rounded-3xl border bg-arcade-surface p-6 shadow-neon md:p-8"
        style={{ borderColor: `${collab.influencer.themeColor}66` }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white"
              style={{ backgroundColor: `${collab.influencer.themeColor}33` }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {collab.influencer.brandName} Official Collaboration
              {collab.influencer.verified && (
                <BadgeCheck className="h-3.5 w-3.5 text-cyan-300" />
              )}
            </span>
            <h1 className="text-3xl font-black text-white">
              {collab.campaign.title}
            </h1>
            {collab.campaign.description && (
              <p className="max-w-2xl text-sm text-arcade-muted">
                {collab.campaign.description}
              </p>
            )}
          </div>

          {collab.campaign.referralCode && (
            <div className="rounded-2xl border border-arcade-border bg-arcade-bg px-4 py-3 text-xs">
              <p className="text-[10px] font-bold uppercase tracking-wider text-arcade-muted">
                Campaign Referral Link
              </p>
              <p className="mt-1 inline-flex items-center gap-1.5 font-mono font-bold text-cyan-300">
                <Link2 className="h-3.5 w-3.5" />
                /r/{collab.campaign.referralCode}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Isolated Branded Game Runtime */}
      <ArcadeGamePlayerClient
        bundle={collab.bundle}
        context="collab_page"
        referralId={attributedReferralId}
      />

      {/* Licensed Assets Manifest */}
      {collab.campaign.licensedAssets.length > 0 && (
        <section className="rounded-2xl border border-arcade-border bg-arcade-surface p-6">
          <h2 className="flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider text-violet-200">
            <FileCheck2 className="h-4 w-4 text-emerald-400" />
            Licensed Collaboration Assets
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {collab.campaign.licensedAssets.map((asset, i) => (
              <div
                key={`${asset.name}-${i}`}
                className="rounded-xl border border-arcade-border bg-arcade-bg p-3.5 text-xs"
              >
                <p className="font-bold text-white">{asset.name}</p>
                <p className="mt-0.5 text-arcade-muted">
                  Rights Holder: {asset.owner}
                </p>
                <p className="mt-0.5 font-mono text-[10px] text-emerald-300">
                  {asset.licenseType}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
