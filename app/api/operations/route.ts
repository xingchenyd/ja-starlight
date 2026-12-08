export async function GET() {
  return Response.json({ error: "旧版运营接口已升级，请使用专业审核端 /review-console。" }, { status: 410 });
}
