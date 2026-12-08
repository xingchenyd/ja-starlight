import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("the homepage shows the field scene immediately and pairs four journey steps with images", async () => {
  const [markup, css, catalogCss] = await Promise.all([
    import("../app/home-design/markup.ts").then((module) => module.homepageMarkup),
    readFile(new URL("../app/studio-home.css", import.meta.url), "utf8"),
    readFile(new URL("../app/home-experience.css", import.meta.url), "utf8"),
  ]);

  assert.match(markup, /class="scene-media"><img src="\/media\//);
  const steps = markup.match(/id="jSteps"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(steps);
  assert.equal((steps.match(/<article class="j-step\b/g) ?? []).length, 4);
  assert.equal((steps.match(/<div class="j-img"><img/g) ?? []).length, 4);
  assert.match(css, /position:sticky/);
  assert.match(catalogCss, /scroll-snap-type: x proximity/);
});
