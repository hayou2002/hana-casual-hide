/**
 * 闲聊隐藏 — 只在宿主渲染层插入这一份脚本。
 *
 * 标记优先使用宿主自己的稳定属性：
 *   [data-drag-dwell-casual-agent]  主助手的闲聊入口
 *   [data-casual-agent-id]          其他助手的闲聊入口
 *
 * 这两类入口在搜索框与 [data-session-list-scroller] 之间组成一个独立块，
 * 因此整块隐藏不会影响普通会话、置顶和搜索结果。
 */
(() => {
  "use strict";

  if (window.__hanaCasualHide) return;
  window.__hanaCasualHide = true;

  const BASE = "/api/apps/hana-casual-hide/routes";
  const BLOCK_MARK = "data-hana-casual-hidden";
  const ENTRY_SELECTOR =
    "[data-drag-dwell-casual-agent], [data-casual-agent-id]";
  const SCROLLER_SELECTOR = "[data-session-list-scroller]";
  let enabled = true;
  let stateLoaded = false;
  let scheduled = false;
  let observer = null;

  const touched = new Set();

  function isElement(node) {
    return !!node && node.nodeType === Node.ELEMENT_NODE;
  }

  function findCasualBlock() {
    const scroller = document.querySelector(SCROLLER_SELECTOR);
    if (!scroller) return null;

    let node = scroller.previousElementSibling;
    while (node && !isElement(node)) node = node.previousElementSibling;
    if (!node) return null;

    // 搜索框本身也可能紧挨着滚动区，不能被误伤。
    if (node.matches("input, textarea, button")) return null;
    if (node.querySelector("input[type='search'], input[placeholder]")) return null;
    if (!node.querySelector(ENTRY_SELECTOR)) return null;
    return node;
  }

  function setHidden(node, hidden) {
    if (!isElement(node)) return;
    if (hidden) {
      touched.add(node);
      node.setAttribute(BLOCK_MARK, "true");
      node.style.setProperty("display", "none", "important");
      return;
    }
    node.removeAttribute(BLOCK_MARK);
    node.style.removeProperty("display");
    touched.delete(node);
  }

  function pruneTouched() {
    for (const node of touched) {
      if (!node.isConnected) touched.delete(node);
    }
  }

  function apply() {
    scheduled = false;
    pruneTouched();
    const block = findCasualBlock();
    if (block) setHidden(block, enabled);

    // 兼容旧版把多个闲聊入口平铺出来的结构；块找不到时逐个兜底。
    for (const entry of document.querySelectorAll(ENTRY_SELECTOR)) {
      const holder = block && block.contains(entry) ? block : entry;
      setHidden(holder, enabled);
    }
  }

  function scheduleApply() {
    if (scheduled) return;
    scheduled = true;
    const raf = window.requestAnimationFrame || ((callback) => setTimeout(callback, 16));
    raf(() => {
      try {
        apply();
      } catch (error) {
        console.warn("[hana-casual-hide] apply failed:", error);
      }
    });
  }

  async function readState() {
    const bridge = window.hana;
    if (!bridge?.getServerPort || !bridge?.getServerToken) return;
    try {
      const [port, token] = await Promise.all([
        bridge.getServerPort(),
        bridge.getServerToken(),
      ]);
      const response = await fetch(`http://127.0.0.1:${port}${BASE}/state`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = await response.json().catch(() => null);
      if (!data || data.ok === false || !data.state) return;
      const next = data.state.enabled !== false;
      stateLoaded = true;
      if (next !== enabled) {
        enabled = next;
        scheduleApply();
      }
    } catch {
      // App 未安装/未批准时保持当前状态；默认开启，不影响隐藏。
    }
  }

  function startObserver() {
    if (!document.body || observer) return;
    observer = new MutationObserver(scheduleApply);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });
  }

  function start() {
    apply();
    startObserver();
    void readState();
    window.setInterval(() => {
      scheduleApply();
      void readState();
    }, 1200);
    window.addEventListener("focus", () => {
      scheduleApply();
      void readState();
    });
    window.addEventListener("storage", scheduleApply);
  }

  window.__hanaCasualHideGetState = () => ({
    enabled,
    stateLoaded,
    touched: touched.size,
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();
