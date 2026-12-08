import { revokeSession } from "../../../../lib/auth/accounts";
import { authEnvironment } from "../../../../lib/auth/environment";
import { authErrorResponse, validateMutationOrigin } from "../../../../lib/auth/request";

export async function POST(request: Request) {
  try {
    const { db, config } = await authEnvironment();
    validateMutationOrigin(request, config);
    const body = (await request.json().catch(() => ({}))) as { scope?: string };
    const role = body.scope === "review" || request.headers.get("x-starlight-scope") === "review" ? "reviewer" : "admin";
    return Response.json(
      { loggedOut: true, role },
      { headers: { "set-cookie": await revokeSession(db, config, request, role), "cache-control": "no-store" } },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
