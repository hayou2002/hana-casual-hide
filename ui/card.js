import { createArmedAction, createCardKit } from "./hana-card.js";

const API_BASE = "/api/apps/hana-casual-hide/routes";
const kit = createCardKit({
  route: API_BASE,
  errorText: "无法连接到闲聊隐藏服务",
});

let state = { version: 1, enabled: true, updatedAt: "" };
let patch = { installed: false, detail: "正在检查…" };
let busy = false;

function surfaceSession() {
  try {
    return new URL(window.location.href).searchParams.get("appSurfaceSession") || "";
  } catch {
    return "";
  }
}

function announceReady() {
  try {
    window.parent?.postMessage({ type: "ready" }, "*");
    window.parent?.postMessage(
      {
        protocol: "hana.plugin.ui",
        version: 1,
        kind: "event",
        type: "hana.ready",
      },
      "*",
    );
  } catch {
    // The page also works when opened directly.
  }
}

async function api(path, init = {}) {
  const session = surfaceSession();
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      credentials: "same-origin",
      ...init,
      headers: {
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(session ? { "X-Hana-App-Surface-Session": session } : {}),
        ...(init.headers || {}),
      },
    });
  } catch (error) {
    throw new Error(error?.message || "无法连接到闲聊隐藏服务");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok || data?.ok === false) {
    throw new Error(data?.error || data?.message || `请求失败（HTTP ${response.status}）`);
  }
  return data;
}

function setSummary(text) {
  const node = document.getElementById("summary");
  if (node) node.textContent = text;
}

function setStatusTone(tone) {
  const node = document.getElementById("statusDot");
  if (node) node.dataset.tone = tone;
}

function render() {
  const enabled = state.enabled !== false;
  const switchInput = document.getElementById("enabledSwitch");
  const modeBadge = document.getElementById("modeBadge");
  const toggleHint = document.getElementById("toggleHint");
  const patchBadge = document.getElementById("patchBadge");
  const patchHint = document.getElementById("patchHint");
  const rendererText = document.getElementById("rendererText");
  const installBtn = document.getElementById("installBtn");
  const restoreBtn = document.getElementById("restoreBtn");

  if (switchInput) {
    switchInput.checked = enabled;
    switchInput.disabled = busy;
  }
  if (modeBadge) {
    modeBadge.textContent = enabled ? "隐藏中" : "已显示";
    modeBadge.classList.toggle("ok", enabled);
  }
  if (toggleHint) {
    toggleHint.textContent = enabled
      ? "把搜索框下方的助手闲聊入口整块收起。"
      : "关闭后，阿念、极客等闲聊入口会回到侧栏。";
  }

  const installed = patch?.installed === true;
  if (patchBadge) {
    patchBadge.textContent = installed ? "已接管" : "未安装";
    kit.setBadge(patchBadge, patchBadge.textContent, installed ? "ok" : "warn");
  }
  if (patchHint) {
    patchHint.textContent = patch?.detail || (installed ? "侧栏接管脚本已安装。" : "侧栏接管脚本还没有安装。");
  }
  if (rendererText) {
    rendererText.textContent = patch?.renderers
      ? `已检查 ${patch.renderers} 个渲染器，只插入独立脚本。`
      : "只插入独立脚本，不改写 Hana 源码。";
  }
  if (installBtn) installBtn.disabled = busy;
  if (restoreBtn) restoreBtn.disabled = busy || !installed;

  if (!enabled) {
    setStatusTone("idle");
  } else if (installed) {
    setStatusTone("ok");
  } else {
    setStatusTone("bad");
  }

  setSummary(
    !enabled
      ? "助手闲聊区已恢复显示"
      : installed
        ? "助手闲聊区已收起，等待侧栏重绘"
        : "已开启隐藏，但渲染层补丁尚未安装",
  );
}

async function loadStatus() {
  const data = await api("/status");
  if (data.state) state = data.state;
  if (data.patch) patch = data.patch;
  render();
  return data;
}

async function saveEnabled(next) {
  const previous = state.enabled !== false;
  busy = true;
  render();
  try {
    const data = await api("/state", {
      method: "POST",
      body: JSON.stringify({ enabled: next }),
    });
    if (data.state) state = data.state;
    kit.notify(next ? "已收起助手闲聊区" : "已恢复助手闲聊区", "ok");
  } catch (error) {
    state = { ...state, enabled: previous };
    kit.notify(error instanceof Error ? error.message : String(error), "bad");
  } finally {
    busy = false;
    render();
  }
}

async function installPatch() {
  const button = document.getElementById("installBtn");
  busy = true;
  kit.setBusy(button, true, "安装中…");
  render();
  try {
    const data = await api("/install", { method: "POST", body: "{}" });
    if (data.state) state = data.state;
    if (data.patch) patch = data.patch;
    kit.notify("渲染层补丁已安装", "ok");
  } catch (error) {
    kit.notify(error instanceof Error ? error.message : String(error), "bad");
  } finally {
    kit.setBusy(button, false);
    busy = false;
    render();
  }
}

async function removePatch() {
  const button = document.getElementById("restoreBtn");
  busy = true;
  kit.setBusy(button, true, "移除中…");
  render();
  try {
    const data = await api("/restore", { method: "POST", body: "{}" });
    if (data.state) state = data.state;
    if (data.patch) patch = data.patch;
    kit.notify("已移除渲染层补丁", "ok");
  } catch (error) {
    kit.notify(error instanceof Error ? error.message : String(error), "bad");
  } finally {
    kit.setBusy(button, false);
    busy = false;
    render();
  }
}

function bind() {
  const switchInput = document.getElementById("enabledSwitch");
  switchInput?.addEventListener("change", (event) => {
    void saveEnabled(event.currentTarget.checked);
  });

  document.getElementById("installBtn")?.addEventListener("click", () => {
    void installPatch();
  });

  const restoreBtn = document.getElementById("restoreBtn");
  if (restoreBtn) {
    createArmedAction(restoreBtn, {
      idleLabel: "移除补丁",
      armedLabel: "再点一次移除",
      onConfirm: () => {
        void removePatch();
      },
    });
  }

  document.getElementById("refreshBtn")?.addEventListener("click", () => {
    const button = document.getElementById("refreshBtn");
    button.setAttribute("aria-busy", "true");
    loadStatus()
      .then(() => kit.notify("状态已刷新", "ok"))
      .catch((error) => kit.notify(error instanceof Error ? error.message : String(error), "bad"))
      .finally(() => button.removeAttribute("aria-busy"));
  });

  document.getElementById("scrollRegion")?.addEventListener("scroll", () => {
    const region = document.getElementById("scrollRegion");
    region.classList.add("is-scrolling");
    window.clearTimeout(bind.scrollTimer);
    bind.scrollTimer = window.setTimeout(() => region.classList.remove("is-scrolling"), 700);
  }, { passive: true });
}

announceReady();
bind();
loadStatus().catch((error) => {
  setStatusTone("bad");
  setSummary("设置服务暂时不可用");
  kit.notify(error instanceof Error ? error.message : String(error), "bad", 6000);
  render();
});
