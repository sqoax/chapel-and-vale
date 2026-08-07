import { getHistory } from "../../../lib/fund";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(getHistory(), { headers: { "Cache-Control": "no-store" } });
}
