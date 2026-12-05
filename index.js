import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineApp } from "./sdk/app-contract/server-client.js";
import { readStateFile, writeStateFile } from "./lib/state.mjs";

export const name = "hana-casual-hide";

const APP_DIR = path.dirname(fileURLToPath(import.meta.url));
const APP_VERSION = "0.1.0";
const APPLY_SCRIPT = path.join(APP_DIR, "patch", "apply.mjs");
const RESTORE_SCRIPT = path.join(APP_DIR, "patch", "restore.mjs");
const STATUS_SCRIPT = path.join(APP_DIR, "patch", "status.mjs");
const PATCH_SOURCE = path.join(APP_DIR, "ui", "casual-hide.js");
const SCRIPT_NAME = "hana-casual-hide-patch.js";
const MARKER = "data-hana-casual-hide-patch";

function parseResult(output, prefix) {
  const lines = String(output || "").trim().split(/\r?\n/).reverse();
  for (const line of lines) {
    if (!line.startsWith(`${prefix} `)) continue;
    try {
      return JSON.parse(line.slice(prefix.length + 1));
    } catch {
      return null;
    }
  }
  return null;
}

function sandboxArgs(hanaHome) {
  const permissionMode = process.execArgv.some(
    (arg) => arg === "--permission" || arg.startsWith("--experimental-permission"),
  );
  if (!permissionMode) return [];
  return [
    `--allow-fs-read=${hanaHome}`,
    `--allow-fs-read=${os.tmpdir()}`,
    `--allow-fs-write=${hanaHome}`,
    `--allow-fs-write=${os.tmpdir()}`,
  ];
}

async function findNode(sdk) {
  const fromEnv = String(process.env.HANA_NODE_RUNTIME || "").trim();
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;
  try {
    const found = await sdk.process?.resolveExecutable?.({
      candidates: ["node", "node.exe"],
    });
    if (found?.path) return found.path;
  } catch {
    // Fall through to the runtime that started the App host.
  }
  return process.execPath || null;
}

async function runNode(sdk, hanaHome, script, args) {
  const exe = await findNode(sdk);
  if (!exe) return { ok: false, output: "没有找到可用的 Node 运行时" };
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(exe, [...sandboxArgs(hanaHome), script, ...args], {
        cwd: APP_DIR,
        windowsHide: true,
        env: { ...process.env, NODE_OPTIONS: "" },
      });
    } catch (error) {
      resolve({ ok: false, output: String(error?.message || error) });
      return;
    }

    let output = "";
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        // The process may already have exited.
      }
      finish({ ok: false, output: `${output}\n操作超时（30 秒）`.trim() });
    }, 30000);

    child.stdout?.on("data", (chunk) => {
      output += String(chunk);
    });
    child.stderr?.on("data", (chunk) => {
      output += String(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      finish({ ok: false, output: String(error?.message || error) });
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      const parsed = parseResult(output, "PATCH_RESULT");
      finish({
        ok: code === 0 && parsed?.ok !== false,
        code,
        output: output.trim(),
        result: parsed,
      });
    });
  });
}

export default defineApp(async (sdk) => {
  const hanaHome = path.resolve(sdk.dataDir, "..", "..");
  const stateFile = path.join(sdk.dataDir, "state.json");
  const readState = () => readStateFile(stateFile);
  const saveState = (value) => writeStateFile(stateFile, value);
  const runtime = { stateReads: 0, lastStateReadAt: "" };

  const readPatchStatus = async () => {
    const run = await runNode(sdk, hanaHome, STATUS_SCRIPT, ["--home", hanaHome]);
    const patch = parseResult(run.output, "PATCH_STATUS");
    return (
      patch || {
        ok: false,
        installed: false,
        error: run.output || "无法读取渲染层状态",
      }
    );
  };

  const installPatch = async () => {
    const run = await runNode(sdk, hanaHome, APPLY_SCRIPT, [
      "--home",
      hanaHome,
      "--app",
      APP_DIR,
      "--source",
      PATCH_SOURCE,
      "--version",
      APP_VERSION,
    ]);
    const patch = parseResult(run.output, "PATCH_RESULT");
    return (
      patch || {
        ok: false,
        installed: false,
        error: run.output || "安装渲染层补丁失败",
      }
    );
  };

  const removePatch = async () => {
    const run = await runNode(sdk, hanaHome, RESTORE_SCRIPT, ["--home", hanaHome]);
    const patch = parseResult(run.output, "PATCH_RESULT");
    return (
      patch || {
        ok: false,
        installed: true,
        error: run.output || "移除渲染层补丁失败",
      }
    );
  };

  const summary = async () => ({
    state: readState(),
    patch: await readPatchStatus(),
    appVersion: APP_VERSION,
    scriptName: SCRIPT_NAME,
    marker: MARKER,
    runtime: { ...runtime },
  });

  installPatch().catch((error) => {
    void sdk.logger.warn(`[hana-casual-hide] auto patch failed: ${String(error?.message || error)}`);
  });

  await sdk.routes.register((app) => {
    app.get("/state", async (c) => {
      runtime.stateReads += 1;
      runtime.lastStateReadAt = new Date().toISOString();
      return c.json({ ok: true, state: readState() });
    });

    app.post("/state", async (c) => {
      const body = await c.req.json().catch(() => ({}));
      if (typeof body?.enabled !== "boolean") {
        return c.json({ ok: false, error: "enabled 必须是布尔值" }, 400);
      }
      try {
        const state = saveState({ enabled: body.enabled });
        return c.json({ ok: true, state });
      } catch (error) {
        return c.json(
          { ok: false, error: error instanceof Error ? error.message : String(error) },
          500,
        );
      }
    });

    app.get("/status", async (c) => {
      try {
        return c.json({ ok: true, ...(await summary()) });
      } catch (error) {
        return c.json(
          { ok: false, error: error instanceof Error ? error.message : String(error) },
          500,
        );
      }
    });

    app.post("/install", async (c) => {
      const patch = await installPatch();
      return c.json(
        { ok: patch.ok === true, patch, ...(await summary()) },
        patch.ok === true ? 200 : 500,
      );
    });

    app.post("/restore", async (c) => {
      const patch = await removePatch();
      return c.json(
        { ok: patch.ok === true, patch, ...(await summary()) },
        patch.ok === true ? 200 : 500,
      );
    });
  });

  await sdk.logger.info("hana-casual-hide settings card loaded");
});
