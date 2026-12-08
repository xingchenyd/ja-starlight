import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("the homepage story carousel has six selectable stories and loads additional public stories", async () => {
  const [markup, motion, css] = await Promise.all([
    import("../app/home-design/markup.ts").then((module) => module.homepageMarkup),
    readFile(new URL("../app/home-design/motion.js", import.meta.url), "utf8"),
    readFile(new URL("../app/studio-home.css", import.meta.url), "utf8"),
  ]);

  const controls = markup.match(/id="stCtrl"[^>]*>([\s\S]*?)<\/div>/)?.[1];
  assert.ok(controls);
  assert.equal((controls.match(/<button\b/g) ?? []).length, 6);
  assert.equal((controls.match(/aria-pressed="true"/g) ?? []).length, 1);
  assert.match(motion, /Math\.round\(5000 \/ 1\.5\)/);
  assert.match(motion, /storyObserver\.observe\(storyStage\)/);
  assert.match(motion, /getPublicCatalog\(\)/);
  assert.match(motion, /isPublicNow\(item\)/);
  assert.match(motion, /storyControls\.append\(button\)/);
  assert.match(css, /prefers-reduced-motion/);
});
