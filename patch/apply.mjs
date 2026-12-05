#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  applyInjection,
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

function fail(message) {
  emit({
    ok: false,
    installed: false,
    error: String(message || "未知错误").replace(/[\r\n]+/g, " ").trim(),
  });
  process.exit(1);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const hanaHome = resolveHanaHome(args.home);
  const appDir = args.app ? path.resolve(args.app) : "";
  const source = args.source ? path.resolve(args.source) : "";
  const version = String(args.version || "0.1.0");
  if (!hanaHome) fail("找不到 Hana 主目录，请用 --home 指定。");
  if (!appDir) fail("缺少 --app。");
  if (!source || !fs.existsSync(source)) fail(`补丁脚本不存在：${source || "(空)"}`);

  try {
    const result = applyInjection({
      hanaHome,
      appDir,
      sourceFile: source,
      scriptName: "hana-casual-hide-patch.js",
      marker: "data-hana-casual-hide-patch",
      version,
    });
    emit({
      ok: true,
      installed: true,
      version,
      changed: result.changed,
      renderers: result.renderers,
      detail: result.changed
        ? `注入 ${result.renderers} 个渲染器，改动 ${result.changed} 处`
        : "补丁已是最新，无需改动",
      report: result.report,
    });
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }
}

main();
