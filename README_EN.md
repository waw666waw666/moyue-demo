<h1 align="center">moyue-demo</h1>

<p align="center">
  <b>Zero-Backend Interactive Web Demo for MoYueReader</b><br>
  <i>Runs the complete MoYueReader v3.0.0 engine, 8 UI styles, 41 palettes, and 400 offline book covers directly in your browser.</i>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-22272e.svg?style=flat-square" alt="License"></a>
  <a href="https://github.com/waw666waw666/moyue-demo/releases"><img src="https://img.shields.io/badge/Release-v3.0.0-0969da.svg?style=flat-square" alt="Release v3.0.0"></a>
  <a href="https://waw666waw666.github.io/moyue-demo/"><img src="https://img.shields.io/badge/Live%20Demo-Open%20Now-10b981.svg?style=flat-square" alt="Live Demo"></a>
  <a href="https://github.com/waw666waw666/MoYueReader"><img src="https://img.shields.io/badge/App-MoYueReader-4b5563.svg?style=flat-square" alt="MoYueReader"></a>
</p>

<p align="center">
  <a href="./README.md">简体中文</a> |
  <a href="./README_EN.md"><b>English</b></a> |
  <a href="https://waw666waw666.github.io/moyue-demo/">Open Live Demo</a> |
  <a href="https://github.com/waw666waw666/MoYueReader">Main App Repo</a> |
  <a href="https://github.com/waw666waw666/MoYueCoverStudio">Cover Studio</a>
</p>

---

## Highlights

- **Full Reader Engine in Browser**: Embeds the complete MoYueReader frontend, 7 SIL OFL 1.1 open-source fonts, 400 offline WebP book covers, and 6 showcase documents organized into 3 folder groups. The left interactive control bar provides live two-way sync for all 8 UI styles, 41 day/night sub-palettes, font size/line-height/typography controls, purifier & warm eye-protection toggles, the 50-cover picker, and one-click sample opening.
- **Phone & Tablet Hardware Silhouettes**: Renders inside a realistic Phone (`375x812`) or Tablet (`768x1024`, 4-column bookshelf) viewport on desktop, and automatically switches to native full-screen edge-to-edge layout when opened on real phones or tablets.
- **Offline Drag-and-Drop Preview (`.md` / `.txt` / `.jsonl`)**: Import or drag-and-drop local Markdown, web-novel TXT, or SillyTavern `.jsonl` archives for instant in-browser parsing and purification via `FileReader` — zero server uploads.

## Local Preview & Asset Sync

```bash
# Sync latest frontend assets & samples from ../MoYueReader
python sync_from_app.py

# Serve locally with any static HTTP server
python -m http.server 8080
```

## Related Projects

- Author: [waw666waw666](https://github.com/waw666waw666)
- Main Android App: [MoYueReader](https://github.com/waw666waw666/MoYueReader) (Offline Markdown / TXT / JSONL reader source & APK)
- Cover Generator: [MoYueCoverStudio](https://github.com/waw666waw666/MoYueCoverStudio) (8-style, 400-plate HTML5 Canvas 2D procedural cover engine)

## License

[MIT License](LICENSE)
