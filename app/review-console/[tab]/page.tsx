import ReviewConsoleRoute from "../ReviewConsoleRoute";

export default async function ReviewConsoleTabPage({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  return <ReviewConsoleRoute tab={tab} />;
}
