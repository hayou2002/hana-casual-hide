import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { normalizeState, readStateFile, writeStateFile } from "../lib/state.mjs";

test("defaults to enabled when the state file is missing", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hana-casual-hide-"));
  const state = readStateFile(path.join(dir, "missing.json"));
  assert.equal(state.enabled, true);
  fs.rmSync(dir, { recursive: true, force: true });
});

test("normalizes invalid state to enabled", () => {
  assert.equal(normalizeState({ enabled: "no" }).enabled, true);
  assert.equal(normalizeState({ enabled: false }).enabled, false);
});

test("writes and reads state atomically", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hana-casual-hide-"));
  const file = path.join(dir, "state.json");
  writeStateFile(file, { enabled: false });
  const state = readStateFile(file);
  assert.equal(state.enabled, false);
  assert.match(state.updatedAt, /^\d{4}-\d{2}-\d{2}T/);
  fs.rmSync(dir, { recursive: true, force: true });
});
