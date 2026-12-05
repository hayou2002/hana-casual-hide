#!/usr/bin/env node
import {
  removeInjection,
  resolveHanaHome,
} from "./hana-patch.mjs";

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    if (next && !next.startsWith("--")) {
      args[key] = next;
      index += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function emit(result) {
  process.stdout.write(`PATCH_RESULT ${JSON.stringify(result)}\n`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const hanaHome = resolveHanaHome(args.home);
  if (!hanaHome) {
    emit({
      ok: false,
      installed: true,
      error: "找不到 Hana 主目录",
    });
    process.exit(1);
  }
  try {
    const result = removeInjection({
      hanaHome,
      scriptName: "hana-casual-hide-patch.js",
      marker: "data-hana-casual-hide-patch",
    });
    emit({
      ok: true,
      installed: false,
      changed: result.changed,
      renderers: result.renderers,
      detail: result.changed
        ? `移除 ${result.changed} 处补丁`
        : "没有检测到补丁，无需改动",
    });
  } catch (error) {
    emit({
      ok: false,
      installed: true,
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

main();
