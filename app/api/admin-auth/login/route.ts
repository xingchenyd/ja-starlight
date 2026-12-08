import { authenticateAdminKey } from "../../../../lib/auth/accounts";
import { authEnvironment } from "../../../../lib/auth/environment";
import { sessionCookieNameForRole } from "../../../../lib/auth/policy";
import { authErrorResponse, jsonBody, validateMutationOrigin } from "../../../../lib/auth/request";

export async function POST(request: Request) {
  try {
    const { db, config } = await authEnvironment();
    validateMutationOrigin(request, config);
    const body = await jsonBody(request);
    const result = await authenticateAdminKey(db, config, request, body);
    const sessionCookieName = sessionCookieNameForRole(result.admin.role === "reviewer" ? "reviewer" : "admin");
    return Response.json(
      { admin: result.admin, sessionCookieName },
      { headers: { "set-cookie": result.session.cookie, "cache-control": "no-store" } },
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}
