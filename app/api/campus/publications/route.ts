const retired = () => Response.json({ error: "校园运营端已下线" }, { status: 410 });
export const GET = retired;
export const POST = retired;
