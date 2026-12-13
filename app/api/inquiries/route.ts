import { env } from "cloudflare:workers";
import { ensureCoreSchema } from "../../../db/runtime";

export async function POST(request: Request) {
  await ensureCoreSchema();
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    role?: string;
    email?: string;
    phone?: string;
    message?: string;
  };
  const name = String(body.name || "").trim().slice(0, 120);
  const roleLabel = String(body.role || "合作企业 / HR").trim().slice(0, 60);
  const email = String(body.email || "").trim().toLowerCase().slice(0, 254);
  const phone = String(body.phone || "").trim().slice(0, 40);
  const message = String(body.message || "").trim().slice(0, 3000);

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "请填写有效的称呼/企业名称与联系邮箱" }, { status: 400 });
  }

  const id = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO contact_inquiries(id,name,role_label,email,phone,message,status,created_at,updated_at) VALUES(?,?,?,?,?,?,'pending',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)",
  )
    .bind(id, name, roleLabel, email, phone, message)
    .run();

  return Response.json({ ok: true, id });
}
