<h1 align="center">墨阅在线交互演示站 · moyue-demo</h1>

<p align="center">
  <b>零后端纯静态浏览器演示 · 直跑墨阅 MoYueReader 完整阅读器内核</b><br>
  <i>Pure-static interactive web demo running the full MoYueReader v3.0.0 engine directly in your browser with zero uploads.</i>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22272e.svg?style=flat-square" alt="License"></a>
  <a href="https://github.com/waw666waw666/moyue-demo/releases"><img src="https://img.shields.io/badge/Release-v3.0.0-0969da.svg?style=flat-square" alt="Release v3.0.0"></a>
  <a href="https://waw666waw666.github.io/moyue-demo/"><img src="https://img.shields.io/badge/Live%20Demo-立即体验-10b981.svg?style=flat-square" alt="Live Demo"></a>
  <a href="https://github.com/waw666waw666/MoYueReader"><img src="https://img.shields.io/badge/App-MoYueReader-4b5563.svg?style=flat-square" alt="MoYueReader"></a>
</p>

<p align="center">
  <a href="./README.md"><b>简体中文</b></a> |
  <a href="./README_EN.md">English</a> |
  <a href="https://waw666waw666.github.io/moyue-demo/">在线体验 (Live Demo)</a> |
  <a href="https://github.com/waw666waw666/MoYueReader">主程序仓库</a> |
  <a href="https://github.com/waw666waw666/MoYueCoverStudio">封面引擎</a>
</p>

---

## 体验内容

- **真机内核直跑**：内嵌墨阅完整阅读器前端、7 套 SIL OFL 1.1 开源字体、400 款离线精绘 WebP 书封以及 6 篇官方示例文档（按 3 文件夹分组挂载），左侧提供全功能实时交互面板，一键切换 8 大流派、全部 41 套日夜子配色、字号/行距/字体、净化与暖光护眼开关、50 款封面工坊以及 6 篇示例直读。
- **真机双形态体验**：桌面端默认以真实手机外壳（`375×812` + 顶部挖孔状态栏与底部手势条）居中运行，一键切换真机平板形态（`768×1024`，书架自动变为 4 列）；使用真实手机或平板访问本页时自动隐藏外框、全屏贴合当前设备比例。
- **本地拖入 `.md` / `.txt` / `.jsonl` 试看**：支持点击导入或直接拖放本机 Markdown、网文 TXT 或 SillyTavern `.jsonl` 对话存档，由浏览器 `FileReader` 在本地内存解析与净化预览，不向任何服务器发送内容。

## 本地运行与同步

```bash
# 从主仓库同步最新前端资源与示例文档（默认读取同级 ../MoYueReader）
python sync_from_app.py

# 启动任意静态服务器预览
python -m http.server 8080
```

## 相关项目

- 作者主页：[waw666waw666](https://github.com/waw666waw666)
- 主程序仓库：[MoYueReader](https://github.com/waw666waw666/MoYueReader)（Android 离线 Markdown / TXT / JSONL 阅读器源码与 APK）
- 封面生成算法仓库：[MoYueCoverStudio](https://github.com/waw666waw666/MoYueCoverStudio)（8 流派 400 图版程序化 Canvas 2D 书封引擎）

## 许可协议

[MIT License](LICENSE)
