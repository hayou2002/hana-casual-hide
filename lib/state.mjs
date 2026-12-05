import fs from "node:fs";
import path from "node:path";

export const DEFAULT_STATE = Object.freeze({
  version: 1,
  enabled: true,
});

export function normalizeState(value) {
  return {
    version: 1,
    enabled: value?.enabled !== false,
    updatedAt: typeof value?.updatedAt === "string" ? value.updatedAt : "",
  };
}

export function readStateFile(file) {
  try {
    return normalizeState(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    return normalizeState(DEFAULT_STATE);
  }
}

export function writeStateFile(file, value) {
  const next = normalizeState({
    ...value,
    updatedAt: new Date().toISOString(),
  });
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temporary = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(temporary, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  fs.renameSync(temporary, file);
  return next;
}
