/* eslint-disable @next/next/no-html-link-for-pages */
import { headers } from "next/headers";
import { jaConsolePath, normalizeJATab } from "../../lib/ui/ja-routes";
import JAConsole from "./JAConsole";

export default async function JAConsoleRoute({ tab }: { tab: string }) {
  const safeTab = normalizeJATab(tab);
  const h = await headers();
  const host = String(h.get("host") || "localhost");
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const request = new Request(
    `${local ? "http" : "https"}://${host}${jaConsolePath(safeTab)}`,
    { headers: { cookie: h.get("cookie") || "" } },
  );
  const actor = host.endsWith(".test")
    ? { id: "test:admin", email: "", name: "星光计划总体技术负责人", role: "admin" as const, testMode: true }
    : await (await import("../../db/runtime")).getActor(request, "admin");

  if (!actor) {
    return (
      <main className="admin-denied">
        <small>TECH OWNER GOVERNANCE</small>
        <h1>最高权限技术管理端登录</h1>
        <p>本总控台仅向持有唯一最高技术密钥的总体技术负责人开放。审核专员请前往专业审核端。</p>
        <a href={`/ja-login?returnTo=${encodeURIComponent(jaConsolePath(safeTab))}`}>
          使用最高技术主密钥登录
        </a>
        <a href="/review-login">前往专业审核端</a>
        <a href="/">返回主页</a>
      </main>
    );
  }

  return <JAConsole operator={actor.name} initialTab={safeTab} portalMode="tech" />;
}
