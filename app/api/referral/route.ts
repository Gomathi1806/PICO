import { NextRequest, NextResponse } from "next/server";
import { getReferralStats, recordReferral } from "@/lib/referrals";
import { safeHandler } from "@/lib/safe-handler";

/**
 * POST  /api/referral   { referrer: string, referee: string }
 *   Records a referral. No-op if storage isn't configured.
 *
 * GET   /api/referral?fid=<n>
 *   Returns { invited, credit } for a given FID.
 *
 * No payment gating — referrals are free; the spam defense is the per-FID
 * rate limit inherited from safeHandler.
 */
export const POST = safeHandler(
  "referral.record",
  async (req: NextRequest): Promise<NextResponse> => {
    const body = (await req.json()) as {
      referrer?: unknown;
      referee?: unknown;
    };
    if (typeof body.referrer !== "string" || typeof body.referee !== "string") {
      return NextResponse.json(
        { error: "Both `referrer` and `referee` must be FID strings." },
        { status: 400 },
      );
    }
    const result = await recordReferral(body.referrer, body.referee);
    return NextResponse.json(result);
  },
);

export const GET = safeHandler(
  "referral.stats",
  async (req: NextRequest): Promise<NextResponse> => {
    const fid = req.nextUrl.searchParams.get("fid");
    if (!fid) {
      return NextResponse.json({ error: "Missing ?fid param" }, { status: 400 });
    }
    const stats = await getReferralStats(fid);
    return NextResponse.json(stats);
  },
);
