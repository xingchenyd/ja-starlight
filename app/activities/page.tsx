import PublicHeader from "../components/PublicHeader";
import AnalyticsBeacon from "../components/AnalyticsBeacon";
import ActivityCatalog from "./ActivityCatalog";

export default async function ActivitiesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string }> }) {
  const { q = "", category = "全部活动" } = await searchParams;
  return (
    <main className="public-page" style={{ minHeight: "100vh", background: "#f3f6f7" }}>
      <AnalyticsBeacon eventType="page_view" targetType="activity" />
      <PublicHeader active="activities" dark={true} />
      <ActivityCatalog initialQuery={q} initialCategory={category} />
    </main>
  );
}
