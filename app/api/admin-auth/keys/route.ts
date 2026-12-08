import { writeAudit } from "../../../../db/runtime";
import { createReviewerKey, getAdminActor, listAdminKeys } from "../../../../lib/auth/accounts";
import { authEnvironment } from "../../../../lib/auth/environment";
import { authErrorResponse, jsonBody, validateMutationOrigin } from "../../../../lib/auth/request";

export async function GET(request: Request) {
  const { db, config } = await authEnvironment();
  const actor = await getAdminActor(db, config, request);
  if (!actor) return Response.json({ error: "仅最高权限技术负责人可查看与管理平台密钥" }, { status: 401 });
  return Response.json({ keys: await listAdminKeys(db) });
}

export async function POST(request: Request) {
  try {
    const { db, config } = await authEnvironment();
    validateMutationOrigin(request, config);
    const actor = await getAdminActor(db, config, request);
    if (!actor) return Response.json({ error: "仅最高权限技术负责人可签发审核端密钥" }, { status: 401 });
    const body = await jsonBody(request);
    const created = await createReviewerKey(db, config, body.label, actor.id);
    await writeAudit(actor.id, "issue-reviewer-key", "admin_credential", created.id);
    return Response.json({ ok: true, credential: created }, { status: 201, headers: { "cache-control": "no-store" } });
  } catch (error) {
    return authErrorResponse(error);
  }
}
