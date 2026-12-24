# Antigravity 本地增强套件 (Windows 专属)

**专为 Google Antigravity (2.12.2 ~ 2.43.0+) 打造的轻量、纯离线、逐字节可还原的 Windows 桌面增强与原生菜单汉化工具。**

<div align="center">

[![Release](https://img.shields.io/github/v/release/huashuimoyv/antigravity-chinese?label=Release&color=blue&logo=github)](https://github.com/huashuimoyv/antigravity-chinese/releases)
[![Platform](https://img.shields.io/badge/Platform-Windows%20Only-red?logo=windows)](https://www.microsoft.com/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js)](https://nodejs.org/)
[![License](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![Tests](https://img.shields.io/badge/Tests-47%20Passed-brightgreen)](test/)

</div>

---

> [!IMPORTANT]
> **平台兼容性特别说明（仅支持 Windows，不兼容 macOS / Linux）**  
> 本工具专为 **Windows 10 / 11** 平台深度定制，内部依赖 Windows 原生启动架构、WPF 桌面工具与 Win32 图标/窗口底层接口，仅适配 Windows 版 Antigravity 目录与架构。**目前完全不支持 macOS 与 Linux 系统**，请勿在 macOS 环境下运行。

---

## 版本定位说明（2.43.0+ 官方已内置中文）

- **`v1.1.0` 起（推荐，适配 Antigravity `2.43.0+`）**：由于 Google 已从 `2.43.0` 起官方内置简体中文界面，本项目正式轻装转型为 **Windows 桌面增强套件**——彻底移除沉重的网页端翻译词库与全页 DOM 监听，启动更快、零渲染负担，聚焦官方未提供的顶栏实时脉搏大盘、本地历史用量热力图、原生菜单汉化、界面精简、代理与透明图标等核心增强能力。
- **旧版客户端（`2.42.0` 及以下）**：如果你仍在使用尚未内置中文的旧版 Antigravity 并需要完整网页端汉化，请前往下载最终完整汉化归档版 [**`v1.0.20`**](https://github.com/huashuimoyv/antigravity-chinese/releases/tag/v1.0.20)。

---

## 核心特性

- **顶栏实时脉搏条与历史用量大盘**：在顶部标题栏右侧紧凑展示实时生成速度（TPS / TTFT / 模型与工具耗时对比）、按模型折算的估算费用与缓存节省、多模型额度（5 小时 / 日 / 周）与消耗速率预测，以及零后台写盘的本地历史用量统计大盘（12 周活跃热力图、缓存冰山图与分模型筛选表），不占用底部输入框空间。
- **原生菜单汉化与小标题中文守护**：网页界面已交由 Antigravity `2.43.0+` 官方自带中文处理，套件仅保留零负担的 **Windows 顶部原生菜单栏汉化**（`文件 / 编辑 / 视图 / 窗口 / 帮助 / 连接到 WSL` 等 39 项）与 **侧边栏英文对话标题自动中文守护**。
- **清爽首页与模型菜单精简**：隐藏首页冗杂问候与模型选择菜单底部的订阅升级横幅，采用居中悬浮首页输入框并移除对话输入框多余外框，界面更干净聚焦。
- **无感智能启动器**：桌面与开始菜单图标可接管为无窗口智能启动入口，客户端或补丁更新后点击即可自动重启完成热补丁。
- **本地网络代理与窗口记忆**：支持一键注入本地网络代理（默认 127.0.0.1:7890）；自动记忆窗口尺寸与最大化状态，避免重启后打回原形。
- **专属透明图标与任务栏联动**：内置标准 Windows 多尺寸透明猫耳图标，主进程自动注入窗口与任务栏，彻底消除任务栏白底方块。
- **非破坏性追加与逐字节还原**：采用独创原生 ASAR 尾部追加算法，原文件数据零破坏；点击恢复后，`app.asar` 的 SHA-256 哈希值与 Google 官方原包 100% 逐字节完全一致。

---

## 快速上手

### 环境要求
- **操作系统**：Windows 10 / Windows 11（**不支持 macOS**）
- **客户端**：Antigravity 桌面客户端（官方认证支持 2.12.2 ~ 2.43.0 及后续微版本）

---

### 方法一：便携桌面版（推荐）

1. 前往 [Releases 页面](https://github.com/huashuimoyv/antigravity-chinese/releases/latest) 下载最新版 `antigravity-chinese-v1.1.0-portable.zip`；
2. 解压到任意目录，双击运行 **`启动汉化工具.exe`**；
3. 点击界面的 **“一键启动 Antigravity”**（或 “更新补丁并启动”），工具会自动完成打补丁并拉起客户端。

*(如需卸载补丁恢复官方原版，退出客户端后在工具界面中点击“恢复官方原版 / 恢复官方英文”即可秒级逐字节还原)*

---

### 方法二：命令行 CLI（开发者使用）

在项目根目录下执行（需 Node.js 22.12+）：

```powershell
# 1. 检查客户端版本与补丁状态
node cli.js check

# 2. 退出客户端后安装补丁
node cli.js install

# 3. 恢复官方原始资源包
node cli.js restore
```

若客户端安装在自定义路径，可添加 `--path`：
```powershell
node cli.js install --path "D:\Apps\Antigravity"
```

---

## 自动化测试验证

项目内置 47 项自动化测试套件（其中 46 项离线单元测试全部通过，1 项本机实包验证在 CI/未指定实包路径时默认跳过；覆盖 ASAR 规范互认、自适应兼容、实时 TPS/费用/额度预测与历史用量大盘、原生菜单与中文标题守卫、代理注入、图标注入、发布流水线与归档校验及容灾恢复）：

```powershell
npm test
```

---

## 开源协议

本项目遵守 [MIT License](LICENSE) 开源协议。仅供个人学习与交流使用，与 Google、Electron 官方无任何隶属关系。
