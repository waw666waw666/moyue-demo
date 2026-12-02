# 墨阅在线交互演示站（moyue-demo）

[墨阅 MoYueReader](https://github.com/waw666waw666/MoYueReader) 的纯静态在线交互体验站，可直接托管于 GitHub Pages 或 Cloudflare Pages，零后端、零数据上传。

## 体验内容

- **真机内核直跑**：内嵌墨阅完整阅读器前端、7 套 SIL OFL 1.1 开源字体、400 款离线精绘 WebP 书封以及 6 篇官方示例文档（按 3 文件夹分组挂载），左侧提供全功能实时交互面板，一键切换 8 大流派、全部 41 套日夜子配色、字号/行距/字体、净化与护眼开关以及 50 款封面工坊。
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
- 主程序仓库：[MoYueReader](https://github.com/waw666waw666/MoYueReader)（Android 离线 Markdown 阅读器源码与 APK）
- 封面生成算法仓库：[MoYueCoverStudio](https://github.com/waw666waw666/MoYueCoverStudio)（8 流派 400 图版程序化 Canvas 2D 书封引擎）

---

## English Summary

Static, zero-backend interactive web demo for [MoYueReader](https://github.com/waw666waw666/MoYueReader). Runs the real reader engine, all 8 UI styles, 400 offline WebP book covers, 7 SIL OFL 1.1 fonts, and 6 built-in showcase Markdown documents directly in the browser, with authentic Phone & Tablet hardware silhouettes and local `.md` drag-and-drop preview.
