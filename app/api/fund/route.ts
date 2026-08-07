import { getFund } from "../../../lib/fund";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await getFund(), { headers: { "Cache-Control": "no-store" } });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "Unable to calculate the fund value.";
    console.error(`Fund refresh failed: ${message}`);
    return Response.json({ error: message }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
