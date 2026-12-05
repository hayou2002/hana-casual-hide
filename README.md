<p align="center">
  <img src="assets/readme/hero.svg" alt="闲聊隐藏" width="720">
</p>

<p align="center">
  <img alt="Hana App" src="https://img.shields.io/badge/Hana_App-manifest_v2-3f6a5c">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-d97863">
</p>

# 闲聊隐藏

把 Hana 左侧栏搜索框下方的「阿念 / 极客」等助手闲聊入口整块收起，让侧栏只留下真正要看的会话。

只隐藏助手闲聊区，不动普通会话、置顶、日期分组和聊天记录搜索；不修改 Hana 的 React 源码或打包文件。

## 功能

- **卡片总开关**：开启后隐藏助手闲聊区，关闭后立即恢复。
- **右侧详细设置**：生效范围、补丁诊断和恢复步骤放在 E 区功能面板。
- **独立渲染层脚本**：只往当前渲染器插入一份独立 JS，不改写宿主代码。
- **安装 / 修复 / 移除**：Hana 更新渲染器后，点一次「安装 / 修复」即可重新接管。
- **稳定标记兼容**：优先识别 `data-drag-dwell-casual-agent` 与 `data-casual-agent-id`，同时兼容旧版平铺结构。

## 安装

1. 从 [Releases](https://github.com/hayou2002/hana-casual-hide/releases) 下载 `hana-casual-hide-0.1.1.zip`。
2. 在 Hana 的「扩展」页选择本地安装，或把 zip 拖进扩展页，按提示批准 `app/process.spawn`。
3. 首次安装后按一次 `Ctrl+R` 重载渲染层。
4. 打开「卡片中心 → 闲聊隐藏」。

也可以直接把仓库目录放进 `<HANA_HOME>/apps/`，再在扩展页的「待批准」里批准。

## 使用

- 卡片就是唯一入口；Hana 设置里不再重复出现「闲聊隐藏」页。
- 卡片里的总开关控制是否隐藏助手闲聊区。
- 卡片右侧的「详细设置」打开 E 区面板，里面有生效范围、渲染层状态和恢复说明。
- 关闭总开关会立即恢复闲聊区；「移除补丁」会从渲染层删除独立脚本，之后可以随时重新安装。

## 它怎么工作

- App 后端只在需要时运行 `patch/apply.mjs`，把 `ui/casual-hide.js` 复制到当前 Hana 渲染器，并在聊天页 `index.html` 里插入一行 script 标签。
- 脚本找到 `[data-session-list-scroller]` 的前一个兄弟块；这个块里包含主助手闲聊行和其他助手头像条时，给它加 `display: none`。
- 用 `MutationObserver` 跟随 React 重绘；开关状态由 App 路由 `/state` 提供，脚本每 1.2 秒同步一次。
- 普通会话列表在 scroller 内部，因此不会被误伤。

## 数据位置

- 开关状态：`<HANA_HOME>/app-data/hana-casual-hide/state.json`
- 渲染层脚本：`<HANA_HOME>/artifacts/renderer/<version>/hana-casual-hide-patch.js`

## 兼容性

- 需要 Hana `1.6.20-beta` 及以上。
- 当前在 Hana `1.6.22-beta` 上验证。
- Hana 更新渲染器后，闲聊区如果重新出现，打开卡片点「安装 / 修复」。

## 开发

```powershell
npm test
node patch/status.mjs --home "$env:USERPROFILE\.hanako"
node patch/apply.mjs --home "$env:USERPROFILE\.hanako" --app . --source ui/casual-hide.js --version 0.1.0
```

目录：

```text
index.js              App 后端与路由
lib/state.mjs         开关状态读写
patch/                渲染层注入、状态检查、移除
ui/casual-hide.js     侧栏脚本
ui/card.html          卡片设置页
ui/panel.html         E 区详细设置页
test/                 node:test
```

## 不做什么

- 不隐藏普通会话、置顶会话、日期分组或聊天记录搜索。
- 不修改助手、模型、记忆和聊天内容。
- 不删除任何会话或消息。

## License

[MIT](LICENSE)
