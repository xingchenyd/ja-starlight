import { writeAudit } from "../../../../../db/runtime";
import { getAdminActor, revokeReviewerKey } from "../../../../../lib/auth/accounts";
import { authEnvironment } from "../../../../../lib/auth/environment";
import { authErrorResponse, validateMutationOrigin } from "../../../../../lib/auth/request";

export async function PATCH() {
  return Response.json({ error: "已关闭旧密钥恢复接口。技术主密钥通过服务器安全轮换，审核密钥由技术负责人签发或吊销。" }, { status: 410 });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { db, config } = await authEnvironment();
    validateMutationOrigin(request, config);
    const actor = await getAdminActor(db, config, request);
    if (!actor) return Response.json({ error: "仅最高权限技术负责人可吊销审核端密钥" }, { status: 401 });
    const { id } = await context.params;
    const result = await revokeReviewerKey(db, id);
    await writeAudit(actor.id, "revoke-reviewer-key", "admin_credential", id);
    return Response.json(result);
  } catch (error) {
    return authErrorResponse(error);
  }
}
