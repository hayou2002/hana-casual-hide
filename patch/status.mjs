#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import {
  findChatRenderers,
  hasMarker,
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

function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return "";
  }
}

function emit(result) {
  process.stdout.write(`PATCH_STATUS ${JSON.stringify(result)}\n`);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const hanaHome = resolveHanaHome(args.home);
  if (!hanaHome) {
    emit({ ok: false, installed: false, error: "找不到 Hana 主目录" });
    return;
  }

  const renderers = findChatRenderers(hanaHome);
  const reports = renderers.map((renderer) => {
    const scriptFile = path.join(renderer.dir, "hana-casual-hide-patch.js");
    const pages = renderer.pages.map((page) => ({
      page: path.basename(page),
      injected: hasMarker(readText(page), "data-hana-casual-hide-patch"),
    }));
    return {
      renderer: path.basename(renderer.dir),
      script: fs.existsSync(scriptFile),
      pages,
    };
  });
  const installed = reports.some(
    (report) => report.script && report.pages.some((page) => page.injected),
  );
  emit({
    ok: true,
    installed,
    renderers: reports.length,
    detail: installed
      ? `已接管 ${reports.filter((report) => report.script).length} 个渲染器`
      : "渲染层还没有安装补丁",
    report: reports,
  });
}

main();
