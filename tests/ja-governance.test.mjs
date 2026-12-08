import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("registration ownership distinguishes JA and enterprise publishers", async () => {
  const governance = await import("../lib/services/registration-governance.ts");

  assert.equal(governance.registrationReviewScope("ja:seed"), "ja");
  assert.equal(governance.registrationReviewScope("ja:admin-1"), "ja");
  assert.equal(governance.registrationReviewScope("enterprise-1"), "enterprise");
  assert.equal(governance.canReviewRegistration("ja", "admin-1", "ja:seed"), true);
  assert.equal(governance.canReviewRegistration("ja", "admin-1", "enterprise-1"), false);
  assert.equal(governance.canReviewRegistration("enterprise", "enterprise-1", "enterprise-1"), true);
  assert.equal(governance.canReviewRegistration("enterprise", "enterprise-1", "ja:seed"), false);
});

test("JA and Review consoles expose dedicated camp publishing, registration governance and official portrait certification", async () => {
  const [routes, reviewRoutes, consoleSource] = await Promise.all([
    import("../lib/ui/ja-routes.ts"),
    import("../lib/ui/review-routes.ts"),
    readFile(new URL("../app/ja-console/JAConsole.tsx", import.meta.url), "utf8"),
  ]);

  assert.equal(routes.jaConsolePath("registrations"), "/ja-console/publish-activities");
  assert.equal(reviewRoutes.reviewConsolePath("publish-activities"), "/review-console/publish-activities");
  assert.match(consoleSource, /训练营\/共创营/);
  assert.match(consoleSource, /complete-activity/);
  assert.match(consoleSource, /text\/csv;charset=utf-8/);
  assert.match(consoleSource, /reviewOfficialRegistration/);
  assert.match(consoleSource, /<SidePanel/);
});

test("registration API routes JA and enterprise decisions through separate scopes", async () => {
  const source = await readFile(
    new URL("../app/api/registrations/route.ts", import.meta.url),
    "utf8",
  );

  assert.match(source, /scope === "ja"/);
  assert.match(source, /businessContext/);
  assert.match(source, /hasBusinessRole/);
  assert.match(source, /businessHost/);
  assert.match(source, /canReviewRegistration/);
  assert.match(source, /seedActivities\.find/);
  assert.match(source, /活动不存在或已下线/);
  assert.doesNotMatch(source, /publisherOwnerId === "ja:seed"\s*\n\s*\)/);
});
