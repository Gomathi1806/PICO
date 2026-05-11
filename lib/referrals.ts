import { getRedis } from "./upstash";

/**
 * Referral system for pico — viral loop.
 *
 * Data model (Upstash Redis):
 *   pico:ref:by:<fid>          → string — the referrer's FID for this user
 *   pico:ref:invitees:<fid>    → set of FIDs this user has invited
 *   pico:credit:<fid>          → integer — free-call credits remaining
 *
 * Granting policy: when a referee makes their first signup via ?ref= link,
 * both referrer and referee get N free credits, expiring in 30 days.
 * Free credits are consumed as the user calls tools (one credit per call).
 *
 * This module only handles bookkeeping. Actual credit redemption (skipping
 * x402 payment when credit > 0) is wired into the route handlers.
 */

export const REFERRAL_CREDIT_GRANT = 2;
const CREDIT_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type ReferralResult =
  | { ok: true; firstTime: boolean }
  | {
      ok: false;
      reason:
        | "self-referral"
        | "already-referred"
        | "storage-unavailable"
        | "invalid";
    };

function isValidFid(fid: unknown): fid is string {
  return (
    typeof fid === "string" &&
    fid.length > 0 &&
    fid.length < 32 &&
    /^[0-9]+$/.test(fid)
  );
}

export async function recordReferral(
  rawReferrer: string,
  rawReferee: string,
): Promise<ReferralResult> {
  if (!isValidFid(rawReferrer) || !isValidFid(rawReferee)) {
    return { ok: false, reason: "invalid" };
  }
  if (rawReferrer === rawReferee) return { ok: false, reason: "self-referral" };

  const redis = getRedis();
  if (!redis) return { ok: false, reason: "storage-unavailable" };

  const byKey = `pico:ref:by:${rawReferee}`;
  const existing = await redis.get<string>(byKey);
  if (existing) return { ok: false, reason: "already-referred" };

  await redis.set(byKey, rawReferrer);
  await redis.sadd(`pico:ref:invitees:${rawReferrer}`, rawReferee);

  // Grant credits to both sides; if the user already has credits, top up
  // (incrby creates the key if absent).
  const referrerKey = `pico:credit:${rawReferrer}`;
  const refereeKey = `pico:credit:${rawReferee}`;
  await Promise.all([
    redis.incrby(referrerKey, REFERRAL_CREDIT_GRANT),
    redis.incrby(refereeKey, REFERRAL_CREDIT_GRANT),
    redis.expire(referrerKey, CREDIT_TTL_SECONDS),
    redis.expire(refereeKey, CREDIT_TTL_SECONDS),
  ]);

  return { ok: true, firstTime: true };
}

export async function getReferralStats(
  fid: string,
): Promise<{ invited: number; credit: number }> {
  if (!isValidFid(fid)) return { invited: 0, credit: 0 };
  const redis = getRedis();
  if (!redis) return { invited: 0, credit: 0 };
  const [invited, credit] = await Promise.all([
    redis.scard(`pico:ref:invitees:${fid}`),
    redis.get<number>(`pico:credit:${fid}`),
  ]);
  return { invited: Number(invited ?? 0), credit: Number(credit ?? 0) };
}
