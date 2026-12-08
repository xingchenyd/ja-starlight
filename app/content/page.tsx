import PublicHeader from "../components/PublicHeader";
import AnalyticsBeacon from "../components/AnalyticsBeacon";
import ContentCatalog from "./ContentCatalog";

export default async function Content({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { q = "", category = "全部内容" } = await searchParams;
  return (
    <main className="public-page" style={{ minHeight: "100vh", background: "#f3f6f7" }}>
      <AnalyticsBeacon eventType="page_view" targetType="content" />
      <PublicHeader active="content" dark={true} />
      <ContentCatalog initialQuery={q} initialCategory={category} />
    </main>
  );
}
