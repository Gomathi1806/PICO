import { NextRequest, NextResponse } from "next/server";

/**
 * Farcaster Mini App webhook endpoint. The Farcaster client (Warpcast et al.)
 * POSTs lifecycle events here:
 *   - frame_added       — user added the Mini App to their dock
 *   - frame_removed
 *   - notifications_enabled
 *   - notifications_disabled
 *
 * For now we just acknowledge with 200; later, persist `notificationToken`
 * + `notificationUrl` from the payload to power push notifications.
 *
 * Spec: https://miniapps.farcaster.xyz/docs/specification/webhooks
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    console.log("[pico] farcaster webhook:", JSON.stringify(body));
  } catch (e) {
    console.error("[pico] farcaster webhook parse error:", e);
  }
  return NextResponse.json({ ok: true });
}
