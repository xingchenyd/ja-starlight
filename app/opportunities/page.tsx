import PublicHeader from "../components/PublicHeader";
import AnalyticsBeacon from "../components/AnalyticsBeacon";
import OpportunityCatalog from "./OpportunityCatalog";

export default async function Opportunities({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { q = "", category = "全部类别" } = await searchParams;
  return (
    <main className="public-page" style={{ minHeight: "100vh", background: "#f3f6f7" }}>
      <AnalyticsBeacon eventType="page_view" targetType="job" />
      <PublicHeader active="opportunities" dark={true} />
      <OpportunityCatalog initialQuery={q} initialCategory={category} />
    </main>
  );
}
