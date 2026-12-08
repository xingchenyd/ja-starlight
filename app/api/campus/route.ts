const retired = () =>
  Response.json(
    { error: "校园运营端已下线，星光伙伴标识与审核管理已统一迁入专业审核端与技术管理端。" },
    { status: 410 },
  );

export const GET = retired;
export const POST = retired;
