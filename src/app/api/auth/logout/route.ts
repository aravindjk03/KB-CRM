import { clearSession } from "@/lib/auth";
import { assertSameOrigin, errorResponse, json } from "@/lib/api";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await clearSession();
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
