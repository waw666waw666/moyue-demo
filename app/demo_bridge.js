/* ═══════════════════════════════════════════════════════════════════════════
 * MoYueReader Web Demo Bridge (100% Offline Browser NativeBridge Emulation)
 * - Runs completely inside the browser; zero server uploads.
 * - Preloads the 6 official showcase Markdown documents from samples_bundle.js.
 * - Supports drag-and-drop / file picker local .md/.txt preview via FileReader.
 * ═══════════════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  const STORAGE_PREFIX = 'moyue_demo_v2_';
  const BOOKS_ROOT = '/storage/emulated/0/Download/MoYue/Books';
  const SAMPLES_DIR = `${BOOKS_ROOT}/项目导览`;
  const LOCAL_DIR = `${BOOKS_ROOT}/本地试看`;
  const customFolders = new Set();
  const isInFrame = window.parent !== window;

  // 在桌面手机/平板外壳内隐藏 Windows/macOS 原生粗滚动条，保持真机触屏观感
  if (isInFrame) {
    const st = document.createElement('style');
    st.textContent = '*{scrollbar-width:none !important}*::-webkit-scrollbar{display:none !important;width:0 !important;height:0 !important}';
    document.head.appendChild(st);
  }

  function lsGet(k) {
    try { return localStorage.getItem(STORAGE_PREFIX + k) || ''; } catch { return ''; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(STORAGE_PREFIX + k, String(v)); } catch {}
  }

  function parseFmSimple(txt) {
    const out = {};
    const m = /^---\s*\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(String(txt || ''));
    if (!m) return out;
    for (const line of m[1].split(/\r?\n/)) {
      const km = /^([a-zA-Z0-9_]+)\s*:\s*(.+?)\s*$/.exec(line);
      if (km) out[km[1]] = km[2].replace(/^['"]|['"]$/g, '').trim();
    }
    return out;
  }

  function countWordsSimple(txt) {
    const body = String(txt || '').replace(/^---\s*\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/, '');
    const cjk = (body.match(/[\u4e00-\u9fa5]/g) || []).length;
    const latin = (body.match(/[a-zA-Z0-9]+/g) || []).length;
    return Math.max(1, cjk + latin);
  }

  function detectBeats(txt) {
    const lines = String(txt || '').split(/\r?\n/);
    let cnt = 0;
    let unit = '节';
    for (const raw of lines) {
      const t = raw.trim();
      if (/^##\s+/.test(t)) {
        cnt++;
        if (/第.{1,4}幕/.test(t)) unit = '幕';
        else if (/第.{1,4}章/.test(t)) unit = '章';
      }
    }
    return { beatCount: cnt, beatUnit: unit };
  }

  function globMatch(pat, str) {
    const esc = String(pat || '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
    try { return new RegExp(`^${esc}$`, 'i').test(String(str || '')); } catch { return false; }
  }

  function hashShort(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  const bundle = window.MOYUE_DEMO_SAMPLES || { dirConfig: {}, files: [] };
  const dirConfig = bundle.dirConfig || {};
  const docsMap = new Map();
  const baseMs = Date.now();

  function buildDocEntry(dirPath, dirName, name, content, mtime) {
    const path = `${dirPath}/${name}`;
    const fm = parseFmSimple(content);
    const totalWords = countWordsSimple(content);
    const proseWords = Math.max(120, Math.round(totalWords * 0.78));
    const { beatCount, beatUnit } = detectBeats(content);
    const baseName = name.replace(/\.(md|markdown|txt)$/i, '');
    const title = fm.title || baseName;

    const autoGroups = [];
    if (dirPath === LOCAL_DIR) autoGroups.push('本地试看');

    return {
      path,
      dirPath,
      dirName,
      name,
      title,
      eyebrow: fm.eyebrow || dirName || '墨阅示例',
      subtitle: fm.subtitle || '',
      fmCover: fm.cover || '',
      coverTpl: '',
      coverImg: '',
      badge: fm.badge || '',
      collection: '',
      autoGroups,
      author: fm.author || '墨阅开源项目',
      group: dirName,
      ext: name.includes('.') ? '.' + name.split('.').pop().toLowerCase() : '.md',
      size: new Blob([content]).size,
      mtime,
      proseWords,
      totalWords,
      beatCount,
      beatUnit,
      isLarge: false,
      contentHash: hashShort(path + ':' + content.slice(0, 512)),
      content,
    };
  }

  function seedDefaultSamples(force) {
    let copied = 0;
    const files = Array.isArray(bundle.files) ? bundle.files : [];
    files.forEach((f, idx) => {
      const subDir = f.subDir || '项目导览';
      const dirPath = `${BOOKS_ROOT}/${subDir}`;
      const path = `${dirPath}/${f.name}`;
      if (!force && docsMap.has(path)) return;
      const entry = buildDocEntry(dirPath, subDir, f.name, f.content || '', baseMs - idx * 60000);
      docsMap.set(entry.path, entry);
      copied++;
    });
    return copied;
  }

  function loadLocalUserDocs() {
    try {
      const raw = lsGet('local_docs');
      if (!raw) return;
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return;
      for (const it of arr) {
        if (!it || !it.name || typeof it.content !== 'string') continue;
        const entry = buildDocEntry(LOCAL_DIR, '本地试看', it.name, it.content, it.mtime || Date.now());
        docsMap.set(entry.path, entry);
      }
    } catch {}
  }

  function saveLocalUserDocs() {
    try {
      const arr = [];
      for (const d of docsMap.values()) {
        if (d.dirPath === LOCAL_DIR) {
          arr.push({ name: d.name, content: d.content, mtime: d.mtime });
        }
      }
      lsSet('local_docs', JSON.stringify(arr.slice(0, 12)));
    } catch {}
  }

  seedDefaultSamples(true);
  loadLocalUserDocs();

  // First-time default prefs & sample resume bar so visitors see a lively shelf immediately
  if (!lsGet('prefs')) {
    lsSet('prefs', JSON.stringify({
      prefsVersion: 8,
      uiStyle: 'sketch',
      preset: 'sketch_paper',
      lastLightPreset: 'sketch_paper',
      lastDarkPreset: 'sketch_night',
      shelfLayout: 'grid',
      shelfSort: 'mtime',
      fontFamily: 'auto',
      fontSize: 15,
      lineHeight: 1.9,
      fullscreen: false,
      historySeeded: true,
    }));
  }
  if (!lsGet('positions')) {
    const first = Array.from(docsMap.values())[0];
    if (first) {
      lsSet('positions', JSON.stringify({ [first.path]: 0.28 }));
      lsSet('lastPath', JSON.stringify(first.path));
    }
  }

  function ok(value) { return JSON.stringify({ ok: true, value }); }
  function err(error) { return JSON.stringify({ ok: false, error: String(error || 'error') }); }

  function stripContent(d) {
    const c = Object.assign({}, d);
    delete c.content;
    return c;
  }

  function listAllBooks() {
    return Array.from(docsMap.values()).sort((a, b) => (b.mtime || 0) - (a.mtime || 0)).map(stripContent);
  }

  function buildFolderTree(rootPath) {
    const groups = new Map();
    for (const d of docsMap.values()) {
      const dp = d.dirPath || SAMPLES_DIR;
      if (!groups.has(dp)) groups.set(dp, { name: d.dirName || dp.split('/').pop(), path: dp, files: [] });
      groups.get(dp).files.push(stripContent(d));
    }
    for (const cf of customFolders) {
      const dp = `${BOOKS_ROOT}/${cf}`;
      if (!groups.has(dp)) groups.set(dp, { name: cf, path: dp, files: [] });
    }
    if (rootPath && rootPath !== BOOKS_ROOT && groups.has(rootPath)) {
      const g = groups.get(rootPath);
      return { name: g.name, path: g.path, dirs: [], files: g.files, totalFiles: g.files.length };
    }
    const dirs = Array.from(groups.values()).map((g) => ({
      name: g.name, path: g.path, dirs: [], files: g.files, totalFiles: g.files.length, lazy: false,
    }));
    const total = dirs.reduce((s, d) => s + d.totalFiles, 0);
    return { name: '墨阅书库', path: BOOKS_ROOT, dirs, files: [], totalFiles: total };
  }

  function makeSiblings(doc) {
    const sameDir = Array.from(docsMap.values())
      .filter((d) => d.dirPath === doc.dirPath)
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    const idx = sameDir.findIndex((d) => d.path === doc.path);
    return {
      prev: idx > 0 ? { path: sameDir[idx - 1].path, name: sameDir[idx - 1].name } : null,
      next: (idx >= 0 && idx < sameDir.length - 1) ? { path: sameDir[idx + 1].path, name: sameDir[idx + 1].name } : null,
    };
  }

  const impl = {
    loadState: (k) => lsGet(k),
    saveState: (k, v) => {
      lsSet(k, v);
      if (k === 'prefs') notifyParentState();
    },
    getPlatformInfo: () => ok({ mediaToken: '', sdk: 35, demoMode: true }),
    getSafeInsets: () => JSON.stringify({
      cutoutTop: 0, cutoutLeft: 0, cutoutRight: 0,
      statusTop: isInFrame ? 28 : 10,
      navBottom: isInFrame ? 16 : 8,
      fullscreen: false,
    }),
    hasStoragePermission: () => true,
    getBatteryInfo: () => ok({ pct: 96, charging: false }),
    getBatteryStatus: () => ok({ pct: 96, charging: false }),
    readClipboard: () => ok(''),
    openExternalUrl: (rawUrl) => {
      const u = String(rawUrl || '').trim();
      const allowed = u === 'https://github.com/waw666waw666'
        || u.startsWith('https://github.com/waw666waw666/')
        || u === 'https://waw666waw666.github.io'
        || u.startsWith('https://waw666waw666.github.io/');
      if (!allowed) return err('链接不在白名单内');
      try {
        window.open(u, '_blank', 'noopener,noreferrer');
        return ok(true);
      } catch {
        return err('无法打开外部链接');
      }
    },
    listCustomFonts: () => ok([]),
    listExternalThemes: () => ok([]),
    getRoots: () => ok([{ path: BOOKS_ROOT, label: '墨阅示例书库', isDefault: true }]),
    getRootsWithCustom: () => ok([{ path: BOOKS_ROOT, label: '墨阅示例书库', isDefault: true }]),
    getShelfBooks: () => ok(listAllBooks()),
    getShelfBooksWithDirs: () => ok(listAllBooks()),
    getFolderTree: (rootPath) => ok(buildFolderTree(rootPath || BOOKS_ROOT)),
    readDirConfig: (dirPath) => ok(dirPath === SAMPLES_DIR ? dirConfig : {}),
    statFile: (path) => {
      const d = docsMap.get(path);
      return ok(d ? { exists: true, mtime: d.mtime, size: d.size } : { exists: false });
    },
    readFile: (path, ifMtime, ifSize) => {
      const d = docsMap.get(path);
      if (!d) return err('未找到该示例文档');
      if (ifMtime && ifSize >= 0 && d.mtime === ifMtime && d.size === ifSize) {
        return ok({ unchanged: true });
      }
      return ok({
        path: d.path,
        name: d.name,
        title: d.title,
        dirPath: d.dirPath,
        content: d.content,
        charCount: d.content.length,
        mtime: d.mtime,
        size: d.size,
        isLarge: false,
        siblings: makeSiblings(d),
      });
    },
    resolveDocLink: (curPath, ref) => {
      const clean = String(ref || '').replace(/^\.\//, '').replace(/\.(md|markdown|txt)$/i, '').trim();
      for (const d of docsMap.values()) {
        const base = d.name.replace(/\.(md|markdown|txt)$/i, '');
        if (d.name === ref || base === clean || d.title === clean || base.includes(clean)) {
          return ok({ path: d.path });
        }
      }
      return err(`未找到文档：${ref}`);
    },
    searchFiles: (q) => {
      const terms = String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
      const items = listAllBooks().filter((b) => {
        const hay = `${b.title} ${b.name} ${b.dirName}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      }).map((b) => Object.assign({}, b, { parentName: b.dirName, parentPath: b.dirPath, rootLabel: '墨阅书库' }));
      return ok({ totalMatched: items.length, items });
    },
    searchContentAsync: (taskId, query) => {
      const q = String(query || '').trim().toLowerCase();
      setTimeout(() => {
        if (!q || typeof window.__moyueSearchEvent !== 'function') return;
        let scanned = 0;
        for (const d of docsMap.values()) {
          scanned++;
          const low = d.content.toLowerCase();
          const idx = low.indexOf(q);
          if (idx >= 0) {
            const s = Math.max(0, idx - 26);
            const e = Math.min(d.content.length, idx + q.length + 46);
            const snippet = d.content.slice(s, e).replace(/\s+/g, ' ');
            let hits = 0, pos = 0;
            while ((pos = low.indexOf(q, pos)) >= 0) { hits++; pos += q.length; }
            window.__moyueSearchEvent({
              taskId, type: 'hit', scanned,
              hit: { path: d.path, name: d.name, title: d.title, count: hits, snippet, offset: idx },
            });
          }
        }
        window.__moyueSearchEvent({ taskId, type: 'done', scanned });
      }, 30);
      return ok({ pending: true });
    },
    cancelSearchContent: () => ok(true),
    browseDirEx: (targetPath) => {
      const p = targetPath || BOOKS_ROOT;
      const node = buildFolderTree(p);
      return ok({
        path: node.path,
        name: node.name,
        parent: p === BOOKS_ROOT ? '' : BOOKS_ROOT,
        isRoot: p === BOOKS_ROOT,
        docCount: node.totalFiles,
        dirs: node.dirs.map((d) => ({ name: d.name, path: d.path, count: d.totalFiles })),
        files: node.files,
        shortcuts: [{ label: '墨阅示例', path: SAMPLES_DIR }],
      });
    },
    browseDir: (targetPath) => impl.browseDirEx(targetPath),
    writeFileOverwrite: (path, content) => {
      const d = docsMap.get(path);
      if (!d) return err('演示模式下仅支持编辑已有示例文档');
      const updated = buildDocEntry(d.dirPath, d.dirName, d.name, String(content || ''), Date.now());
      docsMap.set(path, updated);
      if (d.dirPath === LOCAL_DIR) saveLocalUserDocs();
      return ok({ path, mtime: updated.mtime, size: updated.size, backupPath: '(浏览器演示内存态)' });
    },
    saveDocContent: (path, content) => impl.writeFileOverwrite(path, content),
    createBooksFolder: (rawName) => {
      const clean = String(rawName || '').trim();
      if (!clean || clean === '.' || clean === '..' || clean.startsWith('.') || /[\\/:*?"<>|]/.test(clean)) {
        return err('分组名不能以点开头或包含 / \\ : * ? " < > | 等特殊字符');
      }
      const existed = customFolders.has(clean);
      customFolders.add(clean);
      return ok({
        path: `${BOOKS_ROOT}/${clean}`,
        name: clean,
        created: !existed,
        relPath: `Download/MoYue/Books/${clean}`,
      });
    },
    saveDocCopy: (_dirPath, newName, content) => {
      let safeName = String(newName || '剪贴板文档.md').replace(/[\\/:*?"<>|]/g, '_').trim();
      while (safeName.startsWith('.')) safeName = safeName.slice(1).trim();
      if (!safeName) safeName = '剪贴板文档.md';
      if (!/\.(md|markdown|txt)$/i.test(safeName)) safeName += '.md';
      if (docsMap.has(`${LOCAL_DIR}/${safeName}`)) {
        const dot = safeName.lastIndexOf('.');
        const base = dot > 0 ? safeName.slice(0, dot) : safeName;
        const ext = dot > 0 ? safeName.slice(dot) : '.md';
        for (let i = 1; i <= 99; i++) {
          const cand = `${base}(${i})${ext}`;
          if (!docsMap.has(`${LOCAL_DIR}/${cand}`)) { safeName = cand; break; }
        }
      }
      const entry = buildDocEntry(LOCAL_DIR, '本地试看', safeName, String(content || ''), Date.now());
      docsMap.set(entry.path, entry);
      saveLocalUserDocs();
      return ok({ path: entry.path, name: entry.name, mtime: entry.mtime, size: entry.size });
    },
    saveFileAsCopy: (path, newName, content) => impl.saveDocCopy(path, newName, content),
    seedSampleBooks: (force) => ok(seedDefaultSamples(Boolean(force))),
    restoreSampleBooks: () => {
      const n = seedDefaultSamples(true);
      return ok({ copied: n, dir: SAMPLES_DIR });
    },
    exportBackupJson: (jsonStr) => {
      try {
        const blob = new Blob([String(jsonStr || '{}')], { type: 'application/json;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'moyue-demo-backup.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1500);
        return ok({ path: 'moyue-demo-backup.json' });
      } catch (e) {
        return err(String(e));
      }
    },
    listBackups: () => ok([]),
    copyText: (txt) => {
      const s = String(txt || '');
      const fallback = () => {
        try {
          const ta = document.createElement('textarea');
          ta.value = s;
          ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        } catch {}
      };
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          navigator.clipboard.writeText(s).catch(fallback);
          return true;
        }
      } catch {}
      fallback();
      return true;
    },
    getPendingIntentFile: () => '',
    openUrl: (u) => { try { window.open(u, '_blank', 'noopener'); } catch {} },
    setEyeProtection: (pct) => {
      const val = Math.max(0, Math.min(80, Number(pct || 0)));
      let ov = document.getElementById('moDemoEyeOverlay');
      if (!ov) {
        ov = document.createElement('div');
        ov.id = 'moDemoEyeOverlay';
        ov.style.cssText = 'position:fixed;inset:0;z-index:9999;pointer-events:none;transition:background-color 140ms ease';
        document.body?.appendChild(ov);
      }
      ov.style.backgroundColor = val > 0 ? `rgba(255,176,64,${(val / 100 * 0.28).toFixed(3)})` : 'transparent';
    },
  };

  window.NativeBridge = new Proxy(impl, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === 'string' && /^(?:set|notify|watch|unwatch|haptic|start|stop|clear|request|share)/.test(prop)) {
        return () => {};
      }
      return undefined;
    },
  });

  let stateNotifyRaf = 0;
  function notifyParentState() {
    if (window.parent === window) return;
    if (stateNotifyRaf) return;
    stateNotifyRaf = requestAnimationFrame(() => {
      stateNotifyRaf = 0;
      try {
        const app = window.__moyueApp;
        if (!app) return;
        const p = app.getCurrentPreset();
        const st = app.getActiveStyleObj();
        const palKeys = app.getStylePalettes(st.id) || [];
        const palettes = palKeys.map((k) => {
          const item = app.PRESETS[k];
          return item ? { id: k, name: item.name, dark: Boolean(item.dark), bg: item.bg, accent: item.accent, text: item.heading || item.text } : null;
        }).filter(Boolean);
        const books = listAllBooks().map((b, idx) => ({
          idx,
          path: b.path,
          title: (app.state.shelfCfg?.custom?.[b.path]?.title) || b.title || b.name,
          dirName: b.dirName || '',
          words: b.proseWords || 0,
        }));
        window.parent.postMessage({
          type: 'moyue:state',
          uiStyle: st.id,
          styleName: st.name,
          preset: app.state.prefs.preset,
          presetName: p.name,
          dark: Boolean(p.dark),
          palettes,
          view: app.state.view,
          homeTab: app.state.homeTab || 'shelf',
          drawer: app.state.drawer || '',
          docPath: app.state.doc ? app.state.doc.path : '',
          docTitle: app.state.doc ? (app.state.doc.title || app.state.doc.name) : '',
          fontSize: Number(app.state.prefs.fontSize || 15),
          lineHeight: Number(app.state.prefs.lineHeight || 1.9),
          fontFamily: app.state.prefs.fontFamily || 'auto',
          shelfLayout: app.state.prefs.shelfLayout || 'grid',
          eyeProtect: Number(app.state.prefs.eyeProtect || 0),
          tintMode: app.state.prefs.tintMode || 'rich',
          dialogueBar: Boolean(app.state.prefs.dialogueBar),
          smartReflow: Boolean(app.state.prefs.smartReflow),
          purifyEnabled: Boolean(app.state.purify?.enabled),
          purifyHits: app.state.view === 'reader' && app.state.doc ? Number(app.state.parsed?.report?.totalHits || 0) : 0,
          books,
        }, '*');
      } catch {}
    });
  }
  window.__moyueOnStateChange = notifyParentState;

  window.addEventListener('message', (e) => {
    const msg = e.data;
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string' || !msg.type.startsWith('moyue:')) return;
    const app = window.__moyueApp;
    if (!app) return;

    if (msg.type === 'moyue:setStyle' && msg.styleId) {
      const curDark = Boolean(app.getCurrentPreset().dark);
      app.state.prefs.uiStyle = msg.styleId;
      app.state.prefs.preset = app.resolveStylePreset(msg.styleId, curDark);
      app.savePrefs();
      app.triggerEinkRefresh();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:setPreset' && msg.presetId && app.PRESETS[msg.presetId]) {
      const target = app.PRESETS[msg.presetId];
      if (target.style) app.state.prefs.uiStyle = target.style;
      app.state.prefs.preset = msg.presetId;
      app.savePrefs();
      app.triggerEinkRefresh();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:toggleDark') {
      const curDark = Boolean(app.getCurrentPreset().dark);
      const sid = app.getActiveStyleObj().id;
      app.state.prefs.preset = app.resolveStylePreset(sid, !curDark);
      app.savePrefs();
      app.triggerEinkRefresh();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:setFontSize') {
      if (msg.reset) {
        app.state.prefs.fontSize = 15;
        app.state.prefs.lineHeight = 1.9;
      } else if (typeof msg.value === 'number') {
        app.state.prefs.fontSize = Math.max(13, Math.min(28, Math.round(msg.value)));
      } else if (typeof msg.delta === 'number') {
        app.state.prefs.fontSize = Math.max(13, Math.min(28, Number(app.state.prefs.fontSize || 15) + msg.delta));
      }
      app.savePrefs();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:setLineHeight' && typeof msg.delta === 'number') {
      const next = Math.round((Number(app.state.prefs.lineHeight || 1.9) + msg.delta) * 10) / 10;
      app.state.prefs.lineHeight = Math.max(1.4, Math.min(2.5, next));
      app.savePrefs();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:setFontFamily' && typeof msg.fontFamily === 'string') {
      app.state.prefs.fontFamily = msg.fontFamily;
      app.savePrefs();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:toggleShelfLayout') {
      app.state.prefs.shelfLayout = app.state.prefs.shelfLayout === 'list' ? 'grid' : 'list';
      app.savePrefs();
      app.renderShelf();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:cycleEyeProtect') {
      const cycle = [0, 20, 40, 65];
      const cur = Number(app.state.prefs.eyeProtect || 0);
      app.state.prefs.eyeProtect = cycle.find((v) => v > cur) ?? 0;
      app.savePrefs();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:cycleTintMode') {
      const order = ['rich', 'classic', 'md'];
      const cur = order.indexOf(app.state.prefs.tintMode || 'rich');
      app.state.prefs.tintMode = order[(cur + 1) % order.length];
      app.savePrefs();
      if (app.state.view === 'reader' && app.state.doc) app.rerenderKeepScroll();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:toggleDialogueBar') {
      app.state.prefs.dialogueBar = !app.state.prefs.dialogueBar;
      app.savePrefs();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:toggleSmartReflow') {
      app.state.prefs.smartReflow = !app.state.prefs.smartReflow;
      app.clearDocCache();
      app.savePrefs();
      if (app.state.view === 'reader' && app.state.doc) app.rerenderKeepScroll();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:togglePurify') {
      app.state.purify.enabled = !app.state.purify.enabled;
      app.state.purifyVersion = (app.state.purifyVersion || 0) + 1;
      app.saveStore('purify', app.state.purify);
      app.clearDocCache();
      if (app.state.view === 'reader' && app.state.doc) app.rerenderKeepScroll();
      app.syncSettingsControls();
      app.toast(app.state.purify.enabled ? '已开启净化引擎' : '已暂停净化引擎');
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:switchHomeTab' && msg.tab) {
      if (app.state.drawer) { app.state.drawer = ''; app.state.drawerParent = ''; app.syncChrome(); }
      if (app.state.view === 'reader') app.goHome();
      if (typeof app.switchHomeTab === 'function') app.switchHomeTab(msg.tab);
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:openDrawer' && msg.drawer) {
      const target = String(msg.drawer);
      if (target === 'toc' && app.state.view !== 'reader') {
        const first = listAllBooks()[0];
        if (first) app.openFile(first.path);
        setTimeout(() => { app.openDrawer('toc'); notifyParentState(); }, 460);
        return;
      }
      if (app.state.drawer === target) {
        app.state.drawer = '';
        app.state.drawerParent = '';
        app.syncChrome();
      } else {
        app.openDrawer(target);
      }
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:openCoverStudio') {
      if (app.state.drawer) { app.state.drawer = ''; app.state.drawerParent = ''; app.syncChrome(); }
      if (app.state.view === 'reader') app.goHome();
      const targetPath = (app.state.doc && app.state.doc.path) || (listAllBooks()[0] && listAllBooks()[0].path);
      if (targetPath && typeof app.openBookCustomize === 'function') {
        app.openBookCustomize(targetPath);
      }
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:openBookPath' && msg.path) {
      if (app.state.drawer) { app.state.drawer = ''; app.state.drawerParent = ''; app.syncChrome(); }
      app.openFile(msg.path);
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:openSample') {
      if (app.state.drawer) { app.state.drawer = ''; app.state.drawerParent = ''; app.syncChrome(); }
      const list = listAllBooks();
      const target = list[Number(msg.idx) || 0] || list[0];
      if (target) app.openFile(target.path);
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:goHome') {
      if (app.state.drawer) { app.state.drawer = ''; app.state.drawerParent = ''; app.syncChrome(); }
      if (app.state.view === 'reader') app.goHome();
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:importLocalFile' && msg.name && typeof msg.content === 'string') {
      const cleanName = String(msg.name).replace(/[\\/:*?"<>|]/g, '_');
      const entry = buildDocEntry(LOCAL_DIR, '本地试看', cleanName, msg.content, Date.now());
      docsMap.set(entry.path, entry);
      saveLocalUserDocs();
      app.loadShelf();
      app.openFile(entry.path);
      app.toast(`已本地载入《${entry.title}》`);
      notifyParentState();
      return;
    }

    if (msg.type === 'moyue:setInsets') {
      if (typeof window.__moyueInsets === 'function') {
        window.__moyueInsets({
          cutoutTop: 0, cutoutLeft: 0, cutoutRight: 0,
          statusTop: Number(msg.statusTop ?? 28),
          navBottom: Number(msg.navBottom ?? 16),
          fullscreen: false,
        });
      }
      return;
    }

    if (msg.type === 'moyue:resetDemo') {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith(STORAGE_PREFIX) || k.startsWith('moyue_'))) localStorage.removeItem(k);
      }
      location.reload();
    }
  });

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(notifyParentState, 320);
    // 桌面鼠标右键点击书卡同样唤出 50 款封面工坊（兼容无触屏长按环境）
    document.addEventListener('contextmenu', (e) => {
      const card = e.target && e.target.closest && e.target.closest('[data-bpath]');
      if (!card) return;
      const app = window.__moyueApp;
      if (app && typeof app.openBookCustomize === 'function') {
        e.preventDefault();
        app.openBookCustomize(card.getAttribute('data-bpath'));
      }
    });
  });
})();
