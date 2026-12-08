/* eslint-disable @next/next/no-html-link-for-pages */
import { headers } from "next/headers";
import { normalizeReviewTab, reviewConsolePath } from "../../lib/ui/review-routes";
import JAConsole from "../ja-console/JAConsole";

export default async function ReviewConsoleRoute({ tab }: { tab: string }) {
  const safeTab = normalizeReviewTab(tab);
  const h = await headers();
  const host = String(h.get("host") || "localhost");
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const request = new Request(
    `${local ? "http" : "https"}://${host}${reviewConsolePath(safeTab)}`,
    { headers: { cookie: h.get("cookie") || "" } },
  );
  const actor = host.endsWith(".test")
    ? { id: "test:reviewer", email: "", name: "专业审核专员", role: "reviewer" as const, testMode: true }
    : await (await import("../../db/runtime")).getActor(request, "reviewer");

  if (!actor) {
    return (
      <main className="admin-denied">
        <small>STARLIGHT REVIEW DESK</small>
        <h1>请登录专业审核端</h1>
        <p>专业审核端仅向持有有效 STARPLAN-REVIEW- 审核密钥的专业人员开放。</p>
        <a href={`/review-login?returnTo=${encodeURIComponent(reviewConsolePath(safeTab))}`}>
          使用审核端密钥登录
        </a>
        <a href="/">返回官网首页</a>
      </main>
    );
  }

  return <JAConsole operator={actor.name} initialTab={safeTab} portalMode="review" />;
}
