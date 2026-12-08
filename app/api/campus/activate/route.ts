export async function POST() {
  return Response.json({ error: "旧版校外激活已下线，审核人员请使用技术负责人签发的审核端密钥登录 /review-login。" }, { status: 410 });
}
