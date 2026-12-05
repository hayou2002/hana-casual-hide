import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));

test("manifest identity and routes are consistent", () => {
  assert.equal(manifest.manifestVersion, 2);
  assert.equal(manifest.id, "hana-casual-hide");
  assert.ok(fs.existsSync(path.join(root, manifest.icon)));
  assert.equal(manifest.contributes.settings.ui.route, "/card.html");
  const card = manifest.contributes.cards[0];
  assert.equal(card.route, "/card.html");
  assert.equal(card.functionPanel.route, "/panel.html");
  assert.ok(fs.existsSync(path.join(root, "ui", card.face.image)));
  assert.ok(fs.existsSync(path.join(root, "ui", "card.html")));
  assert.ok(fs.existsSync(path.join(root, "ui", "panel.html")));
});

test("patch markers use the app-specific prefix", () => {
  const source = fs.readFileSync(path.join(root, "ui", "casual-hide.js"), "utf8");
  assert.match(source, /data-drag-dwell-casual-agent/);
  assert.match(source, /data-casual-agent-id/);
  assert.match(source, /hana-casual-hide/);
});
