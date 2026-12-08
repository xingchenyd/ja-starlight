import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("homepage renders darkened background video and links to complete public directories", async () => {
  const [home, sections] = await Promise.all([
    readFile(new URL("../app/home-design/StudioHome.tsx", import.meta.url), "utf8"),
    readFile(new URL("../app/HomeSections.tsx", import.meta.url), "utf8"),
  ]);

  assert.match(home, /\/media\/hero-bg\.mp4/);
  assert.match(home, /v3-hero-scrim/);
  assert.match(sections, /\.slice\(0,\s*[56]\)/);
  assert.match(sections, /href="\/opportunities"/);
  assert.match(sections, /href="\/activities"/);
  assert.match(sections, /href="\/content"/);
  assert.match(sections, /v3-filter-bar/);
});

test("public activity directory exists as a first-class route", async () => {
  const page = await readFile(
    new URL("../app/activities/page.tsx", import.meta.url),
    "utf8",
  );
  assert.match(page, /ActivityCatalog/);
});

test("homepage exposes both filing records through official query links", async () => {
  const page = await readFile(
    new URL("../app/home-design/StudioHome.tsx", import.meta.url),
    "utf8",
  );

  assert.match(page, /湘ICP备2026038303号-1/);
  assert.match(page, /https:\/\/beian\.miit\.gov\.cn\//);
  assert.match(page, /湘公网安备43012102001418号/);
  assert.match(page, /https:\/\/beian\.mps\.gov\.cn\/#\/query\/webSearch\?code=43012102001418/);
});
