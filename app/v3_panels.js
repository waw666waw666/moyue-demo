/* ═══ 墨阅 v3.0 旗舰面板、手势物理、非破坏性工具与原生事件总线 ═══ */
(function () {
  'use strict';
  const app = window.__moyueApp;
  if (!app) return;

  const {
    state, NB, V3, $, esc, fmtNum, fmtSize, fmtTime, fmtRelTime, normPath, highlightMatch,
    SVG, PRESETS, APP_STYLES, loadStore, saveStore, callNative, toast, haptic, copyTextSafe,
    getCurrentPreset, getActiveStyleObj, getStylePalettes, resolveStylePreset, applyTheme, triggerEinkRefresh, savePrefs, syncChrome, syncSettingsControls, renderPresetGrid, renderFontGrid,
    loadShelf, loadRoots, loadTree, renderShelf, renderTreePane, renderHistoryPane, renderHomeHeaderState,
    openFile, handleDocLoaded, triggerPaneEnter, loadLargeChapter, checkLive, parseBlocks, renderArticle, rerenderKeepScroll,
    openDrawer, closeDrawer, goHome, renderTocDrawer, openImportBrowser, renderImportSheet,
    addImportedShelfDir, addImportedRootDir, getDisplayTitleForPath, updateMeta, curChapter,
    recordJumpAnchor, flushProgress, clearDocCache, hideSelBar, runHomeSearch,
  } = app;

  // ─── 1. 通用非原生确认/输入弹层 (#confirmSaveSheet，独立顶层 z-index:40，不关闭底层页面) ───
  function openCustomModal(cfg) {
    $('csaveTitle').textContent = cfg.title || '确认操作';
    $('csaveDesc').textContent = cfg.desc || '';
    const inp = $('csaveInput');
    if (cfg.input) {
      inp.style.display = '';
      inp.value = cfg.inputValue || '';
      inp.placeholder = cfg.inputPlaceholder || '';
    } else {
      inp.style.display = 'none';
      inp.value = '';
    }
    const btns = $('csaveBtns');
    btns.innerHTML = '';
    for (const b of (cfg.buttons || [])) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `mo-btn${b.primary ? ' on' : ''}${b.danger ? ' danger' : ''}`;
      btn.style.cssText = 'width:100%;height:40px';
      btn.textContent = b.label;
      btn.addEventListener('click', () => {
        const val = inp.value;
        if (b.close !== false) { state.modalOpen = false; syncChrome(); }
        if (typeof b.onClick === 'function') b.onClick(val);
      });
      btns.appendChild(btn);
    }
    state.modalOpen = true;
    state.modalOpenedAt = Date.now();
    syncChrome();
    if (cfg.input) setTimeout(() => inp.focus(), 80);
  }
  $('csaveClose')?.addEventListener('click', () => { state.modalOpen = false; syncChrome(); });
  $('csaveGrab')?.addEventListener('click', () => { state.modalOpen = false; syncChrome(); });

  // ─── 2. 外部自定义字体 & 主题皮肤热加载 + 真实电量刷新 ───
  const ALLOWED_STYLE_IDS = new Set(['minimal', 'sketch', 'brutal', 'industrial', 'song_classic', 'stamp_journal', 'eink_retro', 'bauhaus']);
  const THEME_ID_RE = /^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/;
  const THEME_COLOR_KEYS = ['bg', 'surface', 'surface2', 'text', 'muted', 'heading', 'accent', 'accentFg', 'onAccent', 'voiceMe', 'voiceHer', 'voiceKey', 'tension', 'clue', 'whisper', 'codeBg', 'border', 'hairline', 'star'];

  function sanitizeFontFamilyId(name) {
    return String(name || '').replace(/[^a-zA-Z0-9_\-\u4e00-\u9fa5]/g, '_').slice(0, 48) || 'Custom';
  }

  function loadExternalResources() {
    if (!NB) return;
    if (typeof NB.listCustomFonts === 'function') {
      const fr = callNative('listCustomFonts');
      if (fr.ok && Array.isArray(fr.value)) {
        state.customFonts = fr.value.filter((f) => f && f.name && f.path);
        let css = '';
        for (const f of state.customFonts) {
          const url = V3.buildFontUrl(f.path, state.mediaToken);
          if (!url) continue;
          const safeFam = sanitizeFontFamilyId(f.name);
          css += `@font-face{font-family:"MoYueCustom_${safeFam}";src:url("${url}");font-display:swap;}\n`;
        }
        if ($('moFontStyle')) $('moFontStyle').textContent = css;
        if (typeof renderFontGrid === 'function') renderFontGrid();
      }
    }
    if (typeof NB.listExternalThemes === 'function') {
      const tr = callNative('listExternalThemes');
      if (tr.ok && Array.isArray(tr.value)) {
        for (const t of tr.value) {
          if (!t || typeof t !== 'object') continue;
          const tid = String(t.id || '').trim();
          if (!THEME_ID_RE.test(tid) || tid === '__proto__' || tid === 'constructor' || tid === 'prototype') continue;
          const bg = V3.safeColor(t.bg);
          const text = V3.safeColor(t.text);
          if (!bg || !text) continue;
          const clean = {
            style: ALLOWED_STYLE_IDS.has(String(t.style || '')) ? String(t.style) : 'minimal',
            name: String(t.name || tid).slice(0, 16),
            dark: t.dark !== undefined ? Boolean(t.dark) : true,
            fw: (Number.isFinite(Number(t.fw)) && Number(t.fw) >= 300 && Number(t.fw) <= 800) ? Math.round(Number(t.fw)) : 460,
            bg, surface: bg, surface2: bg, text, muted: text, heading: text,
            accent: '#6fb3c8', voiceMe: '#74c7d6', voiceHer: '#e2be84', voiceKey: '#c5a6e2',
            tension: '#d69292', clue: '#7eb59e', whisper: '#9f939c', codeBg: bg,
          };
          for (const ck of THEME_COLOR_KEYS) {
            if (t[ck] !== undefined) {
              const sc = V3.safeColor(t[ck]);
              if (sc) clean[ck] = sc;
            }
          }
          PRESETS[tid] = clean;
        }
      }
    }
    refreshBattery();
  }

  function refreshBattery() {
    if (!NB || typeof NB.getBatteryStatus !== 'function') return;
    const r = callNative('getBatteryStatus');
    if (r.ok && r.value) {
      state.battery = r.value;
      if (state.view === 'reader') updateMeta();
    }
  }
  setInterval(() => {
    if (!document.hidden && state.view === 'reader' && state.prefs.whShowClock) {
      refreshBattery();
      updateMeta();
    }
  }, 30000);

  // ─── 3. 重构版导入中心（文件夹 + 单/多文件多选 + 快捷直达 + 面包屑 + 别名 + 隐藏书回收站） ───
  function renderImportSheetV3() {
    const t = state.importTab;
    const keepImpScroll = $('impScrollBox') ? $('impScrollBox').scrollTop : 0;
    const keepManageScroll = $('impManageWrap') ? $('impManageWrap').scrollTop : 0;
    const sDirs = state.shelfCfg.shelfDirs || [];
    const cRoots = state.shelfCfg.customRoots || [];
    const hiddenList = state.shelfCfg.hidden || [];
    const totalManage = sDirs.length + cRoots.length + hiddenList.length;

    $('impTabShelf').classList.toggle('on', t === 'shelf');
    $('impTabDir').classList.toggle('on', t === 'dir');
    $('impTabManage').classList.toggle('on', t === 'manage');
    $('impTabManage').textContent = totalManage > 0 ? `已导入（${totalManage}）` : '已导入';
    const impChanged = state._lastImpPane !== (t === 'manage' ? 'manage' : 'browse');
    state._lastImpPane = t === 'manage' ? 'manage' : 'browse';
    $('impBrowseWrap').style.display = t === 'manage' ? 'none' : 'flex';
    $('impManageWrap').style.display = t === 'manage' ? 'flex' : 'none';
    if (impChanged) triggerPaneEnter?.(t === 'manage' ? $('impManageWrap') : $('impBrowseWrap'));

    if (t !== 'manage') {
      const b = state.importBrowse || {};
      const shortcuts = b.shortcuts || [];
      const scHost = $('impShortcuts');
      if (scHost) {
        scHost.innerHTML = `<button type="button" class="mo-chip" data-imp-clip="1">读剪贴板</button>` +
          shortcuts.map((s) => `<button type="button" class="mo-chip${normPath(b.path) === normPath(s.path) ? ' on' : ''}" data-imp-sc="${esc(s.path)}">${esc(s.label)}</button>`).join('');
        scHost.querySelector('[data-imp-clip]')?.addEventListener('click', () => { state.drawer = ''; syncChrome(); openClipboardReader(); });
        scHost.querySelectorAll('[data-imp-sc]').forEach((btn) => btn.addEventListener('click', () => openImportBrowser(btn.getAttribute('data-imp-sc'))));
      }

      // 可点击面包屑路径栏
      $('impUpBtn').style.visibility = b.isRoot ? 'hidden' : 'visible';
      const rootP = normPath(b.rootPath || '/storage/emulated/0');
      const curP = normPath(b.path || rootP);
      const rel = curP.startsWith(rootP + '/') ? curP.slice(rootP.length + 1).split('/') : [];
      const crumbs = [{ label: '内部存储', path: rootP }];
      let acc = rootP;
      for (const seg of rel) { acc += '/' + seg; crumbs.push({ label: seg, path: acc }); }
      $('impCrumbs').innerHTML = crumbs.map((c, idx) =>
        `${idx > 0 ? '<span class="mo-imp-sep">/</span>' : ''}<button type="button" class="mo-imp-crumb${idx === crumbs.length - 1 ? ' cur' : ''}" data-crumb="${esc(c.path)}">${esc(c.label)}</button>`
      ).join('');
      $('impCrumbs').querySelectorAll('[data-crumb]').forEach((btn) => btn.addEventListener('click', () => openImportBrowser(btn.getAttribute('data-crumb'))));
      $('impCrumbs').scrollLeft = $('impCrumbs').scrollWidth;

      if (state.importLoading && !((b.dirs && b.dirs.length) || (b.files && b.files.length))) {
        $('impCurCnt').textContent = '读取中…';
        $('impDirList').innerHTML = '<div style="padding:28px 12px;text-align:center;color:var(--muted);font-size:12.5px">正在快速扫描当前目录…</div>';
        $('impCommitBtn').disabled = true;
        $('impCommitBtn').textContent = '正在读取目录…';
        $('impPickFilesBtn').style.display = 'none';
        return;
      }

      const rawFiles = b.files || [];
      const files = t === 'shelf'
        ? rawFiles.filter((f) => f.isDoc !== undefined ? f.isDoc : /\.(md|markdown|txt)$/i.test(f.name || ''))
        : rawFiles;
      const dirs = b.dirs || [];
      $('impCurCnt').textContent = state.importProbing ? `${files.length} 篇 · 统计中` : `${files.length} 篇`;

      const fq = (state.importFilter || '').trim().toLowerCase();
      const fDirs = fq ? dirs.filter((d) => String(d.name || '').toLowerCase().includes(fq)) : dirs;
      const fFiles = fq ? files.filter((f) => String(f.name || '').toLowerCase().includes(fq)) : files;

      const importedShelfSet = new Set(sDirs.map((x) => normPath(x.path)));
      const importedRootSet = new Set([...state.roots.map((x) => normPath(x.path)), ...cRoots.map((x) => normPath(x.path))]);
      const extraShelfSet = new Set([...(state.shelfCfg.extra || []).map(normPath), ...state.shelfBooks.map((x) => normPath(x.path))]);

      const lim = Math.max(80, Number(state.importRenderLimit || 80));
      const visDirs = fDirs.slice(0, lim);
      const remBudget = Math.max(20, lim - visDirs.length);
      const visFiles = fFiles.slice(0, remBudget);
      const hasMore = (fDirs.length > visDirs.length) || (fFiles.length > visFiles.length);

      let html = '';
      if (visDirs.length) {
        html += visDirs.map((d) => {
          const dp = normPath(d.path);
          const already = t === 'shelf' ? importedShelfSet.has(dp) : importedRootSet.has(dp);
          const cnt = t === 'dir'
            ? Number(d.readableCount !== undefined ? d.readableCount : (d.deepDocCount || d.docCount || 0))
            : Number(d.docCount !== undefined ? d.docCount : (d.deepDocCount || 0));
          let subTxt = '';
          if (d.probed === false) {
            subTxt = '轻点进入查看';
          } else if (cnt > 0) {
            subTxt = `${cnt} 篇${t === 'dir' ? '可读文档' : ' MD/TXT'}${d.subDirCount > 0 ? ` · ${d.subDirCount} 个子目录` : ''}`;
          } else if (d.subDirCount > 0) {
            subTxt = `${d.subDirCount} 个子目录`;
          } else if (Number(d.itemCount || 0) > 0) {
            subTxt = `${d.itemCount} 项（无直属文档）`;
          } else {
            subTxt = '空目录';
          }
          return `<div class="mo-imp-item">
            <button type="button" class="mo-imp-main" data-enter="${esc(dp)}">
              <span style="color:var(--accent-fg);display:inline-flex;flex-shrink:0">${SVG.folderSm}</span>
              <div style="flex:1;min-width:0">
                <div class="mo-imp-name">${esc(d.name)}</div>
                <div class="mo-imp-sub">${esc(subTxt)}</div>
              </div>
            </button>
            ${already
              ? '<span class="mo-imp-done">已导入</span>'
              : `<button type="button" class="mo-btn sm" data-quickimp="${esc(dp)}" data-quicklbl="${esc(d.name)}">导入</button>`}
          </div>`;
        }).join('');
      }

      if (visFiles.length) {
        html += `<div class="mo-imp-sec" style="margin-top:${visDirs.length ? '6px' : '0'}">当前目录文档（勾选批量加书架，点文件名直读）</div>`;
        html += visFiles.map((f) => {
          const fp = normPath(f.path);
          const picked = state.importPickedFiles.has(fp);
          const inShelf = extraShelfSet.has(fp) && !(state.shelfCfg.hidden || []).includes(fp);
          return `<div class="mo-imp-file">
            <button type="button" class="mo-imp-chk${picked ? ' on' : ''}" data-pickf="${esc(fp)}" aria-label="勾选文件">${picked ? '✓' : ''}</button>
            <button type="button" class="mo-imp-main" data-openf="${esc(fp)}">
              <span style="color:var(--muted);display:inline-flex;flex-shrink:0">${SVG.fileSm}</span>
              <div style="flex:1;min-width:0">
                <div class="mo-imp-name">${esc(f.name)}</div>
                <div class="mo-imp-sub">${fmtSize(f.size || 0)} · ${fmtTime(f.mtime || 0)}${inShelf ? ' · 已在书架' : ''}</div>
              </div>
            </button>
          </div>`;
        }).join('');
      }

      if (hasMore) {
        const remN = (fDirs.length - visDirs.length) + (fFiles.length - visFiles.length);
        html += `<button type="button" class="mo-btn" id="impShowMoreBtn" style="width:100%;height:36px;margin-top:4px">展开其余 ${remN} 项</button>`;
      }

      if (!html) {
        html = fq
          ? '<div style="padding:20px 10px;text-align:center;color:var(--muted);font-size:12.5px">没有匹配该关键词的文件夹或文档。</div>'
          : '<div style="padding:20px 10px;text-align:center;color:var(--muted);font-size:12.5px">当前目录为空，可点顶部快捷目录或直接导入本文件夹。</div>';
      }
      $('impDirList').innerHTML = html;

      $('impShowMoreBtn')?.addEventListener('click', () => {
        state.importRenderLimit = lim + 120;
        renderImportSheetV3();
      });

      $('impDirList').querySelectorAll('[data-enter]').forEach((btn) => btn.addEventListener('click', () => openImportBrowser(btn.getAttribute('data-enter'))));
      $('impDirList').querySelectorAll('[data-quickimp]').forEach((btn) => btn.addEventListener('click', () => {
        const p = btn.getAttribute('data-quickimp'), lbl = btn.getAttribute('data-quicklbl');
        if (state.importBoth) { addImportedShelfDir(p, lbl); addImportedRootDir(p, lbl); }
        else if (state.importTab === 'shelf') addImportedShelfDir(p, lbl);
        else addImportedRootDir(p, lbl);
      }));
      $('impDirList').querySelectorAll('[data-pickf]').forEach((btn) => btn.addEventListener('click', () => {
        const fp = normPath(btn.getAttribute('data-pickf'));
        if (state.importPickedFiles.has(fp)) state.importPickedFiles.delete(fp);
        else state.importPickedFiles.add(fp);
        haptic('tick');
        renderImportSheetV3();
      }));
      $('impDirList').querySelectorAll('[data-openf]').forEach((btn) => btn.addEventListener('click', () => {
        const fp = normPath(btn.getAttribute('data-openf'));
        state.drawer = ''; syncChrome(); openFile(fp);
      }));

      // 底部按钮与引导文案
      $('impBothBtn').classList.toggle('on', !!state.importBoth);
      const pickedN = state.importPickedFiles.size;
      const pickBtn = $('impPickFilesBtn');
      const commitBtn = $('impCommitBtn');
      if (pickedN > 0) {
        pickBtn.style.display = '';
        pickBtn.textContent = `导入已选 ${pickedN} 篇`;
      } else {
        pickBtn.style.display = 'none';
      }
      if (b.isRoot) {
        commitBtn.disabled = true;
        commitBtn.textContent = '请先点选下方子文件夹或勾选单个文档';
      } else {
        commitBtn.disabled = false;
        const targetLbl = state.importBoth ? '书架 + 目录' : (t === 'shelf' ? '书架' : '目录');
        commitBtn.textContent = `导入「${b.name || '当前文件夹'}」到${targetLbl}`;
      }
    } else {
      // 管理页：书架文件夹（可改别名/移除撤回）+ 目录根（可改别名/移除撤回）+ 已隐藏书籍回收站
      let html = '<div class="mo-imp-sec">书架导入文件夹</div>';
      html += sDirs.length
        ? sDirs.map((d, idx) => `<div class="mo-imp-item"><div style="flex:1;min-width:0"><div class="mo-imp-name">${esc(d.label)}</div><div class="mo-imp-sub">${esc(d.path)}</div></div><button type="button" class="mo-btn sm" data-rensdir="${idx}">别名</button><button type="button" class="mo-btn sm danger" data-rmsdir="${idx}">移除</button></div>`).join('')
        : '<div style="padding:6px 2px;font-size:12px;color:var(--muted)">暂未导入额外书架文件夹。</div>';

      html += '<div class="mo-imp-sec" style="margin-top:8px">目录页导入根目录</div>';
      html += cRoots.length
        ? cRoots.map((d, idx) => `<div class="mo-imp-item"><div style="flex:1;min-width:0"><div class="mo-imp-name">${esc(d.label)}</div><div class="mo-imp-sub">${esc(d.path)}</div></div><button type="button" class="mo-btn sm" data-renroot="${idx}">别名</button><button type="button" class="mo-btn sm danger" data-rmroot="${idx}">移除</button></div>`).join('')
        : '<div style="padding:6px 2px;font-size:12px;color:var(--muted)">暂未导入额外目录根目录。</div>';

      html += `<div class="mo-row" style="margin-top:10px"><span class="mo-imp-sec" style="margin:0">已隐藏书籍回收站（${hiddenList.length}）</span>${hiddenList.length ? '<button type="button" class="mo-btn sm on" id="unhideAllBtn">全部恢复</button>' : ''}</div>`;
      html += hiddenList.length
        ? hiddenList.map((hp) => {
            const name = getDisplayTitleForPath(hp, hp.split('/').pop());
            return `<div class="mo-imp-item"><div style="flex:1;min-width:0"><div class="mo-imp-name">${esc(name)}</div><div class="mo-imp-sub">${esc(hp)}</div></div><button type="button" class="mo-btn sm on" data-unhide="${esc(hp)}">恢复</button></div>`;
          }).join('')
        : '<div style="padding:6px 2px;font-size:12px;color:var(--muted)">没有被隐藏的书籍。</div>';

      $('impManageWrap').innerHTML = html;

      $('impManageWrap').querySelectorAll('[data-rensdir]').forEach((btn) => btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-rensdir'));
        const item = state.shelfCfg.shelfDirs[i];
        if (!item) return;
        openCustomModal({
          title: '修改书架文件夹别名', desc: item.path, input: true, inputValue: item.label,
          buttons: [
            { label: '保存别名', primary: true, onClick: (v) => { if (v.trim()) { item.label = v.trim(); saveStore('shelfCfg', state.shelfCfg); renderShelf(); renderImportSheetV3(); } } },
            { label: '取消' },
          ],
        });
      }));
      $('impManageWrap').querySelectorAll('[data-renroot]').forEach((btn) => btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-renroot'));
        const item = state.shelfCfg.customRoots[i];
        if (!item) return;
        openCustomModal({
          title: '修改目录根目录别名', desc: item.path, input: true, inputValue: item.label,
          buttons: [
            { label: '保存别名', primary: true, onClick: (v) => { if (v.trim()) { item.label = v.trim(); saveStore('shelfCfg', state.shelfCfg); loadRoots(); renderTreePane(); renderImportSheetV3(); } } },
            { label: '取消' },
          ],
        });
      }));
      $('impManageWrap').querySelectorAll('[data-rmsdir]').forEach((btn) => btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-rmsdir'));
        const removed = state.shelfCfg.shelfDirs.splice(i, 1)[0];
        if (removed && state.shelfFilter === normPath(removed.path)) state.shelfFilter = 'all';
        saveStore('shelfCfg', state.shelfCfg);
        loadShelf(); renderImportSheetV3();
        if (removed) toast('已移除书架导入文件夹', { onUndo: () => { state.shelfCfg.shelfDirs.splice(i, 0, removed); saveStore('shelfCfg', state.shelfCfg); loadShelf(); renderImportSheetV3(); } });
      }));
      $('impManageWrap').querySelectorAll('[data-rmroot]').forEach((btn) => btn.addEventListener('click', () => {
        const i = Number(btn.getAttribute('data-rmroot'));
        const removed = state.shelfCfg.customRoots.splice(i, 1)[0];
        saveStore('shelfCfg', state.shelfCfg);
        loadRoots();
        if (removed && state.activeRootPath === normPath(removed.path) && state.roots.length) {
          state.activeRootPath = normPath(state.roots[0].path);
          state.dirState.activeRootPath = state.activeRootPath;
          saveStore('dirState', state.dirState);
          loadTree(state.activeRootPath);
        }
        renderImportSheetV3();
        if (removed) toast('已移除自定义目录', { onUndo: () => { state.shelfCfg.customRoots.splice(i, 0, removed); saveStore('shelfCfg', state.shelfCfg); loadRoots(); renderImportSheetV3(); } });
      }));
      $('impManageWrap').querySelectorAll('[data-unhide]').forEach((btn) => btn.addEventListener('click', () => {
        const hp = normPath(btn.getAttribute('data-unhide'));
        state.shelfCfg.hidden = (state.shelfCfg.hidden || []).filter((x) => x !== hp);
        if (!(state.shelfCfg.extra || []).includes(hp) && !state.shelfBooks.some((b) => normPath(b.path) === hp)) {
          state.shelfCfg.extra.push(hp);
        }
        saveStore('shelfCfg', state.shelfCfg);
        loadShelf(); renderImportSheetV3(); toast('已恢复到书架');
      }));
      $('unhideAllBtn')?.addEventListener('click', () => {
        const snap = (state.shelfCfg.hidden || []).slice();
        state.shelfCfg.hidden = [];
        for (const hp of snap) {
          if (!(state.shelfCfg.extra || []).includes(hp)) state.shelfCfg.extra.push(hp);
        }
        saveStore('shelfCfg', state.shelfCfg);
        loadShelf(); renderImportSheetV3(); toast(`已恢复全部 ${snap.length} 本隐藏书籍`);
      });
    }
    if (t !== 'manage' && $('impScrollBox')) $('impScrollBox').scrollTop = keepImpScroll;
    if (t === 'manage' && $('impManageWrap')) $('impManageWrap').scrollTop = keepManageScroll;
  }

  $('impFilterInput')?.addEventListener('input', (e) => { state.importFilter = e.target.value; renderImportSheetV3(); });
  $('impBothBtn')?.addEventListener('click', () => { state.importBoth = !state.importBoth; renderImportSheetV3(); });
  $('impCommitBtn')?.addEventListener('click', () => {
    if (state.importBrowse.isRoot) return;
    const alias = ($('impAliasInput')?.value || '').trim() || state.importBrowse.name;
    if (state.importBoth) {
      addImportedShelfDir(state.importBrowse.path, alias);
      addImportedRootDir(state.importBrowse.path, alias);
    } else if (state.importTab === 'shelf') {
      addImportedShelfDir(state.importBrowse.path, alias);
    } else {
      addImportedRootDir(state.importBrowse.path, alias);
    }
    if ($('impAliasInput')) $('impAliasInput').value = '';
  });
  $('impPickFilesBtn')?.addEventListener('click', () => {
    const picked = Array.from(state.importPickedFiles);
    if (!picked.length) return;
    let added = 0;
    for (const fp of picked) {
      state.shelfCfg.hidden = (state.shelfCfg.hidden || []).filter((x) => x !== fp);
      if (!(state.shelfCfg.extra || []).includes(fp)) { state.shelfCfg.extra.push(fp); added++; }
    }
    saveStore('shelfCfg', state.shelfCfg);
    state.importPickedFiles.clear();
    loadShelf();
    haptic('confirm');
    toast(`已加入书架 ${added} 篇文档`);
    renderImportSheetV3();
  });

  // ─── 4. 非破坏性净化 & 自定义屏蔽词/替换中心 (#purifySheet) ───
  function bumpPurifyAndRerender() {
    state.purifyVersion++;
    clearDocCache();
    saveStore('purify', state.purify);
    if (state.view === 'reader' && state.doc) rerenderKeepScroll();
  }

  function renderPurifySheet(prefillPattern = '', prefillAction = '') {
    const t = state.purifyTab || 'view';
    const keepViewScroll = $('purPaneView') ? $('purPaneView').scrollTop : 0;
    const keepRulesScroll = $('purPaneRules') ? $('purPaneRules').scrollTop : 0;
    $('purTabView').classList.toggle('on', t === 'view');
    $('purTabRules').classList.toggle('on', t === 'rules');
    $('purTabIo').classList.toggle('on', t === 'io');
    const purChanged = state._lastPurPane !== t;
    state._lastPurPane = t;
    $('purPaneView').style.display = t === 'view' ? 'flex' : 'none';
    $('purPaneRules').style.display = t === 'rules' ? 'flex' : 'none';
    $('purPaneIo').style.display = t === 'io' ? 'flex' : 'none';
    if (purChanged) triggerPaneEnter?.(t === 'view' ? $('purPaneView') : (t === 'rules' ? $('purPaneRules') : $('purPaneIo')));

    const curPath = state.doc ? normPath(state.doc.path) : '';
    const exemptArr = (curPath && state.purify.exempt[curPath]) || [];

    if (t === 'view') {
      const rep = state.parsed.report || { totalHits: 0, ruleStats: [] };
      let html = `
        <div class="mo-sgrp-wrap">
          <div class="mo-sgrp-title">视图与总开关</div>
          <div class="mo-sgrp">
            <div class="mo-row">
              <div class="mo-lbl-col"><span class="mo-lbl">阅读视图模式</span><span class="mo-sublbl">原文件绝不修改，可随时红线核对或看原文</span></div>
              <div class="mo-segbar" id="purViewModeSeg">
                <button class="mo-segbtn${state.viewMode==='purify'?' on':''}" data-pvm="purify">净化</button>
                <button class="mo-segbtn${state.viewMode==='diff'?' on':''}" data-pvm="diff">红线对比</button>
                <button class="mo-segbtn${state.viewMode==='raw'?' on':''}" data-pvm="raw">原文</button>
              </div>
            </div>
            <div class="mo-row">
              <div class="mo-lbl-col"><span class="mo-lbl">启用非破坏性净化</span><span class="mo-sublbl">关闭后仅保留 AI 在 MD 内写的隔离块</span></div>
              <button id="purMasterSw" class="mo-switch${state.purify.enabled?' on':''}" aria-label="总开关"></button>
            </div>
          </div>
        </div>`;

      if (state.doc && rep.ruleStats && rep.ruleStats.length) {
        html += `<div class="mo-sgrp-wrap">
          <div class="mo-sgrp-title">本文档本次命中（共 ${rep.totalHits} 处 · 点右侧可对本书豁免）</div>
          <div class="mo-sgrp">${rep.ruleStats.map((st) => {
            const isEx = exemptArr.includes(st.id);
            return `<div class="mo-rule-row"><div class="mo-rule-main"><div class="mo-rule-name">${esc(st.name)}</div><div class="mo-rule-sub">命中 ${st.hits} 处${st.fromDoc ? ' · 来自本 MD 文档声明' : ''}</div></div><button type="button" class="mo-btn sm${isEx?' on':''}" data-exrule="${esc(st.id)}">${isEx?'已豁免':'豁免本书'}</button></div>`;
          }).join('')}</div>
        </div>`;
      }
      if (state.doc && exemptArr.length) {
        html += `<div class="mo-sgrp"><div class="mo-row"><span class="mo-sublbl">本书已豁免 ${exemptArr.length} 条净化规则</span><button type="button" class="mo-btn sm" id="purClearExBtn">恢复全部</button></div></div>`;
      }

      const presetGroups = Array.isArray(V3.PRESET_GROUPS) && V3.PRESET_GROUPS.length
        ? V3.PRESET_GROUPS
        : [{ id: 'all', title: '内置一键净化开关（每项独立可关）' }];
      for (const grp of presetGroups) {
        const items = grp.id === 'all'
          ? V3.PRESET_META
          : V3.PRESET_META.filter((pm) => pm.group === grp.id);
        if (!items.length) continue;
        html += `<div class="mo-sgrp-wrap">
          <div class="mo-sgrp-title">${esc(grp.title)}</div>
          <div class="mo-sgrp">${items.map((pm) => {
            const on = Boolean(state.purify.presets && state.purify.presets[pm.id]);
            return `<div class="mo-row"><div class="mo-lbl-col"><span class="mo-lbl">${esc(pm.name)}</span><span class="mo-sublbl">${esc(pm.desc)}</span></div><button type="button" class="mo-switch${on?' on':''}" data-preset-sw="${esc(pm.id)}" aria-label="${esc(pm.name)}"></button></div>`;
          }).join('')}</div>
        </div>`;
      }

      $('purPaneView').innerHTML = html;
      $('purViewModeSeg')?.querySelectorAll('[data-pvm]').forEach((b) => b.addEventListener('click', () => {
        state.viewMode = b.getAttribute('data-pvm') || 'purify';
        clearDocCache();
        if (state.view === 'reader' && state.doc) rerenderKeepScroll();
        renderPurifySheet();
        toast(state.viewMode === 'raw' ? '已切回 100% 原始原文' : (state.viewMode === 'diff' ? '已切入红线对比核对视图' : '已切入净化视图'));
      }));
      $('purMasterSw')?.addEventListener('click', () => {
        state.purify.enabled = !state.purify.enabled;
        bumpPurifyAndRerender(); renderPurifySheet();
      });
      $('purPaneView').querySelectorAll('[data-preset-sw]').forEach((b) => b.addEventListener('click', () => {
        const pid = b.getAttribute('data-preset-sw');
        state.purify.presets[pid] = !state.purify.presets[pid];
        bumpPurifyAndRerender(); renderPurifySheet();
      }));
      $('purPaneView').querySelectorAll('[data-exrule]').forEach((b) => b.addEventListener('click', () => {
        if (!curPath) return;
        const rid = b.getAttribute('data-exrule');
        const list = state.purify.exempt[curPath] || [];
        if (list.includes(rid)) state.purify.exempt[curPath] = list.filter((x) => x !== rid);
        else state.purify.exempt[curPath] = [...list, rid];
        bumpPurifyAndRerender(); renderPurifySheet();
      }));
      $('purClearExBtn')?.addEventListener('click', () => {
        if (!curPath) return;
        delete state.purify.exempt[curPath];
        bumpPurifyAndRerender(); renderPurifySheet();
      });
    } else if (t === 'rules') {
      const rules = state.purify.rules || [];
      const curDir = curPath ? curPath.slice(0, curPath.lastIndexOf('/')) : '';
      const defAct = prefillAction || 'delete';
      $('purPaneRules').innerHTML = `
        <div class="mo-imp-sec">新增屏蔽词 / 替换规则</div>
        <input id="prPatIn" class="mo-input" type="text" placeholder="输入要屏蔽的网站、关键词或正则…" value="${esc(prefillPattern)}" />
        <div class="mo-row" style="gap:6px">
          <div id="prModeSeg" class="mo-segbar">
            <button class="mo-segbtn on" data-prm="literal">纯文本</button>
            <button class="mo-segbtn" data-prm="regex">正则</button>
          </div>
          <div id="prScopeSeg" class="mo-segbar">
            <button class="mo-segbtn on" data-prs="global">全书</button>
            ${curDir ? '<button class="mo-segbtn" data-prs="dir">本目录</button>' : ''}
            ${curPath ? '<button class="mo-segbtn" data-prs="book">仅本书</button>' : ''}
          </div>
        </div>
        <div id="prActSeg" class="mo-segbar full">
          <button class="mo-segbtn${defAct==='delete'?' on':''}" data-pra="delete">删词</button>
          <button class="mo-segbtn${defAct==='hide_line'?' on':''}" data-pra="hide_line">藏整行</button>
          <button class="mo-segbtn${defAct==='replace'?' on':''}" data-pra="replace">替换</button>
          <button class="mo-segbtn${defAct==='hide_block'?' on':''}" data-pra="hide_block">藏区间</button>
          <button class="mo-segbtn${defAct==='mask'?' on':''}" data-pra="mask">点开看</button>
        </div>
        <input id="prRepIn" class="mo-input" type="text" placeholder="替换为（仅「替换」动作需要）" style="display:${defAct==='replace'?'':'none'}" />
        <input id="prEndIn" class="mo-input" type="text" placeholder="结束标记（仅「藏区间」需要）" style="display:${defAct==='hide_block'?'':'none'}" />
        <button id="prAddBtn" class="mo-btn on" style="width:100%;height:38px">添加并立即生效</button>
        <div class="mo-imp-sec" style="margin-top:6px">已有规则（${rules.length}）</div>
        <div id="prListHost" style="display:flex;flex-direction:column;gap:6px">${rules.length
          ? rules.map((r, i) => {
              const actTxt = { delete:'删词', hide_line:'藏整行', replace:`→ ${r.replacement||''}`, hide_block:'藏区间', mask:'遮罩' }[r.action] || r.action;
              const scTxt = r.scope?.type === 'book' ? '仅单书' : (r.scope?.type === 'dir' ? '单目录' : '全书');
              return `<div class="mo-rule-row">
                <button type="button" class="mo-imp-chk${r.enabled?' on':''}" data-rtog="${i}">${r.enabled?'✓':''}</button>
                <div class="mo-rule-main"><div class="mo-rule-name">${esc(r.name || r.pattern)}</div><div class="mo-rule-sub">${r.mode==='regex'?'正则':'文本'} · ${esc(actTxt)} · ${scTxt}</div></div>
                <button type="button" class="mo-btn sm danger" data-rdel="${i}">删</button>
              </div>`;
            }).join('')
          : '<div style="padding:10px 2px;font-size:12px;color:var(--muted)">暂无自定义屏蔽词，也可在看书时划词点「屏蔽」快速添加。</div>'
        }</div>`;

      let selMode = 'literal', selScope = 'global', selAct = defAct;
      $('prModeSeg').querySelectorAll('[data-prm]').forEach((b) => b.addEventListener('click', () => {
        selMode = b.getAttribute('data-prm');
        $('prModeSeg').querySelectorAll('[data-prm]').forEach((x) => x.classList.toggle('on', x === b));
      }));
      $('prScopeSeg').querySelectorAll('[data-prs]').forEach((b) => b.addEventListener('click', () => {
        selScope = b.getAttribute('data-prs');
        $('prScopeSeg').querySelectorAll('[data-prs]').forEach((x) => x.classList.toggle('on', x === b));
      }));
      $('prActSeg').querySelectorAll('[data-pra]').forEach((b) => b.addEventListener('click', () => {
        selAct = b.getAttribute('data-pra');
        $('prActSeg').querySelectorAll('[data-pra]').forEach((x) => x.classList.toggle('on', x === b));
        $('prRepIn').style.display = selAct === 'replace' ? '' : 'none';
        $('prEndIn').style.display = selAct === 'hide_block' ? '' : 'none';
      }));
      $('prAddBtn').addEventListener('click', () => {
        const pat = $('prPatIn').value.trim();
        if (!pat) { toast('请输入要屏蔽的词或规则'); return; }
        if (selMode === 'regex' && !V3.isRegexSafe(pat)) { toast('正则语法无效或存在卡死风险'); return; }
        const rule = {
          id: `r_${Date.now()}`,
          name: pat.slice(0, 22),
          enabled: true,
          mode: selMode,
          pattern: pat,
          action: selAct,
          replacement: $('prRepIn').value || '',
          endPattern: $('prEndIn').value.trim(),
          scope: selScope === 'book' ? { type: 'book', targets: [curPath] }
            : (selScope === 'dir' ? { type: 'dir', targets: [curDir] } : { type: 'global', targets: [] }),
        };
        state.purify.rules.unshift(rule);
        bumpPurifyAndRerender();
        haptic('confirm');
        toast('屏蔽规则已生效');
        renderPurifySheet();
      });
      $('prListHost').querySelectorAll('[data-rtog]').forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-rtog'));
        if (!state.purify.rules[i]) return;
        state.purify.rules[i].enabled = !state.purify.rules[i].enabled;
        bumpPurifyAndRerender(); renderPurifySheet();
      }));
      $('prListHost').querySelectorAll('[data-rdel]').forEach((b) => b.addEventListener('click', () => {
        const i = Number(b.getAttribute('data-rdel'));
        const removed = state.purify.rules.splice(i, 1)[0];
        bumpPurifyAndRerender(); renderPurifySheet();
        if (removed) toast('已删除规则', { onUndo: () => { state.purify.rules.splice(i, 0, removed); bumpPurifyAndRerender(); renderPurifySheet(); } });
      }));
    } else {
      $('purPaneIo').innerHTML = `
        <div class="mo-imp-sec">导出屏蔽规则集</div>
        <div style="display:flex;gap:8px">
          <button id="purExpFileBtn" class="mo-btn on" style="flex:1;height:38px">导出到 墨阅屏蔽规则.json</button>
          <button id="purExpCopyBtn" class="mo-btn" style="flex:1;height:38px">复制规则 JSON</button>
        </div>
        <div class="mo-imp-sec" style="margin-top:8px">导入规则（自动兼容「阅读 / Legado」replaceRule.json）</div>
        <textarea id="purImpArea" class="mo-textarea" style="min-height:120px" placeholder="粘贴墨阅规则 JSON 或 Legado 替换净化规则 JSON…"></textarea>
        <div style="display:flex;gap:8px">
          <button id="purPasteBtn" class="mo-btn" style="flex:1;height:38px">粘贴剪贴板</button>
          <button id="purImpRunBtn" class="mo-btn on" style="flex:1;height:38px">合并导入</button>
        </div>`;
      $('purExpFileBtn').addEventListener('click', () => {
        const payload = JSON.stringify({ app: 'MoYueReader', version: 3, rules: state.purify.rules }, null, 2);
        const r = callNative('exportSafeFile', '墨阅规则', '墨阅屏蔽规则.json', payload);
        toast(r.ok ? `已导出至 ${r.value.name}` : (r.error || '导出失败'));
      });
      $('purExpCopyBtn').addEventListener('click', () => {
        copyTextSafe(JSON.stringify(state.purify.rules, null, 2));
        toast('已复制规则 JSON 到剪贴板');
      });
      $('purPasteBtn').addEventListener('click', () => {
        const cr = callNative('readClipboard');
        if (cr.ok && cr.value) $('purImpArea').value = cr.value;
        else toast('剪贴板为空');
      });
      $('purImpRunBtn').addEventListener('click', () => {
        try {
          const parsed = V3.parseRuleImportJson($('purImpArea').value);
          if (!parsed.length) { toast('未识别到有效规则'); return; }
          const existingSig = new Set((state.purify.rules || []).map((r) => `${r.pattern}|${r.action}`));
          let added = 0;
          for (const r of parsed) {
            const sig = `${r.pattern}|${r.action}`;
            if (!existingSig.has(sig)) { state.purify.rules.push(r); existingSig.add(sig); added++; }
          }
          bumpPurifyAndRerender();
          toast(`成功导入 ${added} 条规则（自动去重）`);
          state.purifyTab = 'rules';
          renderPurifySheet();
        } catch (e) {
          toast('JSON 格式解析失败');
        }
      });
    }
    if (t === 'view' && $('purPaneView')) $('purPaneView').scrollTop = keepViewScroll;
    if (t === 'rules' && $('purPaneRules')) $('purPaneRules').scrollTop = keepRulesScroll;
  }

  $('purifyClose')?.addEventListener('click', closeDrawer);
  $('purTabView')?.addEventListener('click', () => { state.purifyTab = 'view'; renderPurifySheet(); });
  $('purTabRules')?.addEventListener('click', () => { state.purifyTab = 'rules'; renderPurifySheet(); });
  $('purTabIo')?.addEventListener('click', () => { state.purifyTab = 'io'; renderPurifySheet(); });
  $('btnPurify')?.addEventListener('click', () => { state.purifyTab = 'view'; openDrawer('purify'); });
  $('purifyPill')?.addEventListener('click', () => { state.purifyTab = 'view'; openDrawer('purify'); });

  // 划词一键屏蔽
  $('selBlockBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const txt = (state.selText || '').trim();
    window.getSelection?.().removeAllRanges();
    hideSelBar();
    if (!txt) return;
    state.purifyTab = 'rules';
    state.drawer = 'purify';
    syncChrome();
    renderPurifySheet(txt, txt.includes('\n') || txt.length > 24 ? 'hide_line' : 'delete');
  });

  const RULE_ID_LABEL_MAP = {
    preset_st_think: '隐藏 AI 思考过程标签',
    preset_st_status: '隐藏酒馆状态栏与变量块',
    preset_st_ooc: '隐藏 OOC 旁白与系统指令',
    preset_st_chat_meta: '清理酒馆导出时间戳头',
    preset_invis: '隐形干扰符清理',
    preset_watermark: '常见水印与域名广告屏蔽',
    preset_urls: '隐藏正文裸露网址',
    preset_forum: '清理采集头信息',
    preset_tail: '清理章尾广告与导航',
    preset_fw: '全角英数规范',
    preset_punct: '标点粘连修复',
    preset_dedup: '折叠重复段落',
    preset_ocr: '扫描错别字纠偏',
    preset_unwrap: 'TXT 硬换行智能合段',
    ai_isolate_block: 'AI 文档隔离块（:::hide）',
    ai_isolate_comment: 'AI 注释隔离块',
    ai_isolate_inline: 'AI 行内隔离',
    ai_isolate_pct: 'AI 隐藏备注（%%）',
  };

  function resolveRuleLabel(ruleId) {
    if (RULE_ID_LABEL_MAP[ruleId]) return RULE_ID_LABEL_MAP[ruleId];
    const hitStat = (state.parsed?.report?.ruleStats || []).find((x) => x.id === ruleId);
    if (hitStat && hitStat.name) return hitStat.name;
    const custom = (state.purify.rules || []).find((r) => r.id === ruleId);
    if (custom) return custom.name || custom.pattern;
    return ruleId;
  }

  function promptExemptRule(ruleId) {
    if (!ruleId || !state.doc) return;
    const curPath = normPath(state.doc.path);
    const list = state.purify.exempt[curPath] || [];
    const already = list.includes(ruleId);
    const label = resolveRuleLabel(ruleId);
    openCustomModal({
      title: already ? '恢复此净化规则？' : '对当前文档豁免此规则？',
      desc: `规则：${label}（仅影响当前文档显示，绝不改原文件）`,
      buttons: [
        {
          label: already ? '恢复拦截' : '对本书放行（不再屏蔽）',
          primary: true,
          onClick: () => {
            if (already) state.purify.exempt[curPath] = list.filter((x) => x !== ruleId);
            else state.purify.exempt[curPath] = [...list, ruleId];
            bumpPurifyAndRerender();
            toast(already ? '已恢复该规则' : '已对本书豁免该规则');
          },
        },
        { label: '取消' },
      ],
    });
  }

  // ─── 5. 源码查看 / 主动编辑弹窗保存 + 写入 MD 文档头 + 文件体检/事务改名/分享 ───
  let srcTab = 'code', srcEditing = false, srcOrigContent = '', srcDirty = false;

  function openSourceSheet(initialTab = 'code', parentDrawer = '') {
    if (!state.doc) { toast('请先打开一篇文档'); return; }
    const isJsonl = /\.jsonl$/i.test(String(state.doc.path || state.doc.name || ''));
    const readOnlyDoc = Boolean(state.doc.isLarge || isJsonl);
    srcTab = initialTab;
    srcEditing = Boolean(state.doc._previewDirty && !readOnlyDoc);
    if (state.doc._diskContent === undefined) state.doc._diskContent = state.doc.content || '';
    srcOrigContent = state.doc._diskContent;
    const curVal = state.doc.content || '';
    srcDirty = Boolean(state.doc._previewDirty || curVal !== srcOrigContent);
    $('srcEditor').value = curVal;
    $('srcEditor').readOnly = !srcEditing;
    $('srcModeBadge').textContent = state.doc.isLarge
      ? '大文档当前分卷（只读）'
      : (isJsonl ? 'JSONL 对话存档（只读）' : (srcDirty ? '预览未保存（未写盘）' : (srcEditing ? '编辑中（未写盘）' : '只读查看')));
    $('srcEditToggle').style.display = readOnlyDoc ? 'none' : '';
    $('srcEditToggle').textContent = srcEditing ? '退出编辑' : '开启编辑';
    $('srcPreviewBtn').style.display = srcEditing ? '' : 'none';
    $('srcSaveBtn').style.display = (srcEditing || srcDirty) && !readOnlyDoc ? '' : 'none';
    renderSourceTabs();
    state.drawerParent = parentDrawer || '';
    state.drawer = 'source';
    syncChrome();
  }

  function renderSourceTabs() {
    const srcChanged = state._lastSrcPane !== srcTab;
    state._lastSrcPane = srcTab;
    $('srcTabCode').classList.toggle('on', srcTab === 'code');
    $('srcTabInfo').classList.toggle('on', srcTab === 'info');
    $('srcPaneCode').style.display = srcTab === 'code' ? 'flex' : 'none';
    $('srcPaneInfo').style.display = srcTab === 'info' ? 'flex' : 'none';
    if (srcChanged) triggerPaneEnter?.(srcTab === 'code' ? $('srcPaneCode') : $('srcPaneInfo'));
    if (srcTab === 'info') renderFileDetailInfo();
  }

  function renderFileDetailInfo() {
    const host = $('srcPaneInfo');
    if (!state.doc) return;
    if (state.doc.isClipboard) {
      host.innerHTML = `<div class="mo-fmeta-box">当前为剪贴板临时阅读文档，尚未落盘。</div>
        <button id="clipSaveDocBtn" class="mo-btn on" style="width:100%;height:40px">另存为正式 MD 文档到书架</button>`;
      $('clipSaveDocBtn').addEventListener('click', () => {
        openCustomModal({
          title: '存为正式文档', desc: '将保存到 Download/MoYue/Books/ 目录并自动加入书架', input: true,
          inputValue: `剪贴板摘录-${new Date().toISOString().slice(0, 10)}.md`,
          buttons: [
            {
              label: '保存并打开', primary: true, onClick: (fn) => {
                const r = callNative('saveDocCopy', '', fn || '剪贴板摘录.md', state.doc.content || '');
                if (r.ok && r.value) { state.drawer = ''; state.drawerParent = ''; syncChrome(); loadShelf(); openFile(r.value.path, { force: true }); toast('已保存至书架'); }
                else toast(r.error || '保存失败');
              },
            },
            { label: '取消' },
          ],
        });
      });
      return;
    }
    const det = callNative('inspectFileDetail', state.doc.path);
    const v = det.ok && det.value ? det.value : { path: state.doc.path, name: state.doc.name, size: state.doc.size, encoding: state.doc.encoding || 'UTF-8', lineEnding: 'LF', lineCount: '-', proseWords: state.parsed.stats.proseWords, sha256Short: '-', images: [] };
    const lineEndDisp = v.lineEnding === 'LARGE' ? '分卷读取' : v.lineEnding;
    const shaDisp = v.sha256Short === 'LARGE' ? '大文件略过' : v.sha256Short;
    const missingImgs = (v.images || []).filter((x) => !x.exists);
    host.innerHTML = `
      <div class="mo-kv-grid">
        <div class="mo-stat-card"><span class="mo-stat-card-k">编码 / 换行</span><span class="mo-stat-card-v" style="font-size:14px">${esc(v.encoding)} · ${esc(lineEndDisp)}</span></div>
        <div class="mo-stat-card"><span class="mo-stat-card-k">大小 / 指纹</span><span class="mo-stat-card-v" style="font-size:14px">${fmtSize(v.size)} · ${esc(shaDisp)}</span></div>
        <div class="mo-stat-card"><span class="mo-stat-card-k">总字数</span><span class="mo-stat-card-v">${fmtNum(v.proseWords)}</span></div>
        <div class="mo-stat-card"><span class="mo-stat-card-k">总行数</span><span class="mo-stat-card-v">${v.lineCount >= 0 ? fmtNum(v.lineCount) : '分卷'}</span></div>
      </div>
      <div class="mo-fmeta-box"><div class="mo-fmeta-path">${esc(v.path)}</div>${(v.images || []).length ? `<div style="margin-top:6px;font-size:11.5px;color:${missingImgs.length?'var(--tension)':'var(--clue)'}">本地图片引用 ${v.images.length} 张${missingImgs.length ? `（缺失 ${missingImgs.length} 张：${esc(missingImgs[0].ref)}）` : '（全部存在）'}</div>` : ''}</div>
      <div style="display:flex;gap:8px">
        <button id="infoRenameBtn" class="mo-btn" style="flex:1;height:38px">安全改名（保进度）</button>
        <button id="infoCopyPathBtn" class="mo-btn" style="flex:1;height:38px">复制路径</button>
      </div>
      <div style="display:flex;gap:8px">
        <button id="infoShareBtn" class="mo-btn" style="flex:1;height:38px">系统分享原文件</button>
        <button id="infoExtOpenBtn" class="mo-btn" style="flex:1;height:38px">用其他应用打开</button>
      </div>`;
    $('infoCopyPathBtn').addEventListener('click', () => { copyTextSafe(v.path); toast('已复制完整路径'); });
    $('infoShareBtn').addEventListener('click', () => { const r = callNative('shareFile', v.path); if (!r.ok) toast(r.error || '分享失败'); });
    $('infoExtOpenBtn').addEventListener('click', () => { const r = callNative('openExternal', v.path); if (!r.ok) toast(r.error || '无法调用外部应用'); });
    $('infoRenameBtn').addEventListener('click', () => promptSafeRename(v.path, v.name));
  }

  function migratePathState(oldP, newP, newName) {
    const op = normPath(oldP), np = normPath(newP);
    if (!op || !np || op === np) return;
    if (op in state.positions) { state.positions[np] = state.positions[op]; delete state.positions[op]; saveStore('positions', state.positions); }
    if (state.largeChPos && (op in state.largeChPos)) { state.largeChPos[np] = state.largeChPos[op]; delete state.largeChPos[op]; saveStore('largeChPos', state.largeChPos); }
    state.bookmarks.forEach((b) => { if (normPath(b.path) === op) { b.path = np; b.name = newName; } });
    saveStore('bookmarks', state.bookmarks);
    state.history.forEach((h) => { if (normPath(h.path) === op) { h.path = np; h.name = newName; } });
    saveStore('history', state.history);
    for (const arrKey of ['extra', 'hidden', 'pinned']) {
      state.shelfCfg[arrKey] = (state.shelfCfg[arrKey] || []).map((x) => normPath(x) === op ? np : x);
    }
    if (state.shelfCfg.custom[op]) { state.shelfCfg.custom[np] = state.shelfCfg.custom[op]; delete state.shelfCfg.custom[op]; }
    if (state.shelfCfg.bookCols && state.shelfCfg.bookCols[op]) { state.shelfCfg.bookCols[np] = state.shelfCfg.bookCols[op]; delete state.shelfCfg.bookCols[op]; }
    saveStore('shelfCfg', state.shelfCfg);
    let purifyChanged = false;
    if (state.purify.exempt[op]) { state.purify.exempt[np] = state.purify.exempt[op]; delete state.purify.exempt[op]; purifyChanged = true; }
    for (const r of (state.purify.rules || [])) {
      if (r && r.scope && r.scope.type === 'book' && Array.isArray(r.scope.targets)) {
        let hit = false;
        r.scope.targets = r.scope.targets.map((tp) => {
          if (normPath(tp) === op) { hit = true; return np; }
          return tp;
        });
        if (hit) purifyChanged = true;
      }
    }
    if (purifyChanged) saveStore('purify', state.purify);
    if (state.stats.perBook && state.stats.perBook[op]) { state.stats.perBook[np] = state.stats.perBook[op]; delete state.stats.perBook[op]; saveStore('stats', state.stats); }
    if (state.lastPath === op) { state.lastPath = np; saveStore('lastPath', np); }
  }

  function promptSafeRename(rawPath, curName) {
    const oldP = normPath(rawPath);
    openCustomModal({
      title: '安全重命名（不丢进度/书签/规则）',
      desc: '不改文件内容、防同名覆盖，自动迁移所有关联记录。',
      input: true, inputValue: curName, inputPlaceholder: '输入新文件名（保留 .md/.txt 后缀）',
      buttons: [
        {
          label: '确认重命名', primary: true, onClick: (nn) => {
            const clean = String(nn || '').trim();
            if (!clean || clean === curName) return;
            const r = callNative('renameFile', oldP, clean);
            if (!r.ok || !r.value) { toast(r.error || '重命名失败'); return; }
            migratePathState(r.value.oldPath, r.value.newPath, r.value.name);
            clearDocCache();
            loadShelf();
            if (state.doc && normPath(state.doc.path) === oldP) {
              openFile(r.value.newPath, { keepScroll: true, force: true });
              if (state.drawer === 'source') renderFileDetailInfo();
            } else if (state.homeTab === 'tree' && state.activeRootPath) {
              loadTree(state.activeRootPath, false);
            }
            if (state.drawer === 'fileAction') { state.drawer = ''; syncChrome(); }
            toast(`已重命名为 ${r.value.name}`);
          },
        },
        { label: '取消' },
      ],
    });
  }

  function promptSaveEditedSource(newText, titleStr = '是否保存改动到原 MD 文件？', closeParentOnAction = false) {
    const doc = state.doc;
    if (!doc) return;
    const isClip = Boolean(doc.isClipboard);
    const parentDir = doc.parentPath || (doc.path ? doc.path.slice(0, doc.path.lastIndexOf('/')) : '');
    openCustomModal({
      title: titleStr,
      desc: isClip ? '当前为剪贴板临时内容，可另存为正式 MD 文档到书架。' : `目标文件：${doc.name}（覆盖前自动留 .bak 备份，绝不静默改盘）`,
      buttons: [
        ...(!isClip ? [{
          label: '覆盖保存原文件（留 .bak）', primary: true, onClick: () => {
            const r = callNative('saveDocContent', doc.path, newText, true);
            if (r.ok && r.value) {
              srcDirty = false; srcOrigContent = newText;
              doc._diskContent = newText; doc._previewDirty = false;
              doc.content = newText; doc.mtime = r.value.mtime; doc.size = r.value.size;
              if ($('srcEditor')) $('srcEditor').value = newText;
              if ($('srcModeBadge')) $('srcModeBadge').textContent = srcEditing ? '编辑中（已保存）' : '只读查看';
              clearDocCache();
              rerenderKeepScroll();
              loadShelf({ async: true, preserveScroll: true });
              haptic('confirm');
              if (closeParentOnAction) closeDrawer();
              toast('已安全保存到原文件');
            } else toast(r.error || '保存失败');
          },
        }] : []),
        {
          label: '另存为副本（原文件不动）', onClick: () => {
            const base = (doc.name || '文档.md').replace(/(\.[^.]+)$/, '-精修$1');
            const r = callNative('saveDocCopy', isClip ? '' : parentDir, base, newText);
            if (r.ok && r.value) {
              srcDirty = false; doc._previewDirty = false;
              state.drawer = ''; state.drawerParent = ''; syncChrome();
              loadShelf();
              openFile(r.value.path, { force: true });
              toast(`已另存为 ${r.value.name}`);
            } else toast(r.error || '另存失败');
          },
        },
        {
          label: '放弃改动并恢复原貌', danger: true, onClick: () => {
            srcDirty = false; doc._previewDirty = false;
            if ($('srcEditor')) $('srcEditor').value = srcOrigContent;
            if ($('srcModeBadge')) $('srcModeBadge').textContent = srcEditing ? '编辑中（未写盘）' : '只读查看';
            if (doc.content !== srcOrigContent) {
              doc.content = srcOrigContent;
              clearDocCache();
              rerenderKeepScroll();
            }
            if (closeParentOnAction) closeDrawer();
            toast('已放弃未保存改动');
          },
        },
        ...(closeParentOnAction ? [{ label: '继续编辑' }] : []),
      ],
    });
  }

  function tryCloseSourceSheet() {
    if (srcDirty) {
      promptSaveEditedSource($('srcEditor').value, '源码有未保存改动，要保存吗？', true);
      return true;
    }
    return false;
  }

  $('srcTabCode')?.addEventListener('click', () => { srcTab = 'code'; renderSourceTabs(); });
  $('srcTabInfo')?.addEventListener('click', () => { srcTab = 'info'; renderSourceTabs(); });
  $('sourceClose')?.addEventListener('click', () => { if (!tryCloseSourceSheet()) closeDrawer(); });
  $('srcCopyBtn')?.addEventListener('click', () => { copyTextSafe($('srcEditor').value); haptic('tick'); toast('已复制 MD 源码'); });
  $('srcEditToggle')?.addEventListener('click', () => {
    srcEditing = !srcEditing;
    $('srcEditor').readOnly = !srcEditing;
    $('srcModeBadge').textContent = srcEditing ? '编辑中（未写盘）' : (srcDirty ? '预览未保存（未写盘）' : '只读查看');
    $('srcEditToggle').textContent = srcEditing ? '退出编辑' : '开启编辑';
    $('srcPreviewBtn').style.display = srcEditing ? '' : 'none';
    $('srcSaveBtn').style.display = (srcEditing || srcDirty) ? '' : 'none';
    if (srcEditing) $('srcEditor').focus();
  });
  $('srcEditor')?.addEventListener('input', () => { if (srcEditing) srcDirty = ($('srcEditor').value !== srcOrigContent); });
  $('srcPreviewBtn')?.addEventListener('click', () => {
    if (!state.doc) return;
    if (state.doc._diskContent === undefined) state.doc._diskContent = srcOrigContent;
    state.doc.content = $('srcEditor').value;
    state.doc._previewDirty = (state.doc.content !== state.doc._diskContent);
    clearDocCache();
    state.drawerParent = ''; state.drawer = ''; syncChrome();
    setTimeout(() => rerenderKeepScroll(), 200);
    toast('已临时预览渲染（尚未保存原文件，点源码可保存）');
  });
  $('srcSaveBtn')?.addEventListener('click', () => promptSaveEditedSource($('srcEditor').value));

  // 可视化调好配色/排版后，一键反写进本书 MD 文档头（完整成对亮暗 Token，防跨极性发糊，弹窗确认才写入）
  function triggerWriteFrontmatter() {
    if (!state.doc || state.doc.isClipboard || state.doc.isLarge) { toast('仅支持写入常规本地文档'); return; }
    const p = getCurrentPreset();
    const patch = {
      bg: p.bg, surface: p.surface, surface2: p.surface2, code_bg: p.codeBg || p.surface,
      text: p.text, heading: p.heading, muted: p.muted,
      accent: p.accent, accent_fg: p.accentFg || p.accent, on_accent: p.onAccent || (p.dark ? '#0c0e12' : '#ffffff'),
      me_color: p.voiceMe, her_color: p.voiceHer, key_color: p.voiceKey,
      tension_color: p.tension, clue_color: p.clue, whisper_color: p.whisper,
      dialogue_bar: Boolean(state.prefs.dialogueBar),
    };
    const nextRaw = V3.upsertFrontmatter(state.doc.content || '', patch);
    srcOrigContent = state.doc.content || '';
    promptSaveEditedSource(nextRaw, `将当前「${p.name}」配色写入本书 MD 文档头？`);
  }
  $('writeFmBtn')?.addEventListener('click', triggerWriteFrontmatter);

  // ─── 6. 整库单文件分区 JSON 备份与还原 (#backupSheet) ───
  const MODULE_LABELS = {
    prefs: '阅读偏好与开关', positions: '阅读进度', bookmarks: '书签与批注',
    history: '阅读历史', shelfCfg: '书架导入/隐藏/自定义封面', purify: '净化与屏蔽词规则',
    collections: '自定义书架分组', stats: '阅读时长统计', expanded: '目录展开态',
    dirState: '目录位置记忆', searchHist: '搜索历史', lastPath: '上次阅读书目',
  };

  function renderBackupSheet(inspectData = null) {
    const host = $('backupBody');
    const snapsRes = callNative('listBackupSnapshots');
    const snaps = (snapsRes.ok && Array.isArray(snapsRes.value)) ? snapsRes.value : [];

    let html = `
      <div class="mo-fmeta-box" style="font-size:12px;color:var(--muted);line-height:1.6">
        全部进度、书签批注、书架分组、屏蔽词和设置打包成 <strong>1 份分区 JSON</strong>（存至 <code>Download/MoYue/墨阅备份.json</code>），还原时可自由勾选单独恢复某几项。
      </div>
      <div style="display:flex;gap:8px">
        <button id="bkRunMainBtn" class="mo-btn on" style="flex:1;height:40px">一键备份</button>
        <button id="bkRunSnapBtn" class="mo-btn" style="flex:1;height:40px">另存时间快照</button>
      </div>`;

    if (inspectData) {
      const mods = inspectData.modules || [];
      html += `
        <div class="mo-imp-sec" style="margin-top:6px">准备还原：${esc(inspectData.name)}（${inspectData.checksumOk ? '校验通过' : '校验异常'}）</div>
        <div style="font-size:11.5px;color:var(--muted)">导出时间 ${fmtTime(inspectData.exportedAt)} · 设备 ${esc(inspectData.device || 'Android')}</div>
        <div id="bkModChecks" style="display:flex;flex-wrap:wrap;gap:6px">${mods.map((m) =>
          `<button type="button" class="mo-chip on" data-bkmod="${esc(m)}">${esc(MODULE_LABELS[m] || m)}（${inspectData.counts?.[m] ?? 0}）</button>`
        ).join('')}</div>
        <div class="mo-row">
          <span class="mo-lbl">还原模式</span>
          <div id="bkModeSeg" class="mo-segbar">
            <button class="mo-segbtn on" data-bkm="merge">智能合并</button>
            <button class="mo-segbtn" data-bkm="overwrite">完全覆盖</button>
          </div>
        </div>
        <div style="display:flex;gap:8px">
          <button id="bkCancelRestore" class="mo-btn" style="flex:1;height:38px">返回</button>
          <button id="bkCommitRestore" class="mo-btn on" style="flex:1;height:38px">确认还原所选</button>
        </div>`;
    } else {
      html += `<div class="mo-imp-sec" style="margin-top:6px">本地备份文件（${snaps.length}）</div>`;
      html += snaps.length
        ? snaps.map((s) => `<div class="mo-imp-item"><div style="flex:1;min-width:0"><div class="mo-imp-name">${esc(s.name)}</div><div class="mo-imp-sub">${fmtSize(s.size)} · ${fmtTime(s.mtime)}</div></div><button type="button" class="mo-btn sm on" data-bkpick="${esc(s.path)}">还原</button></div>`).join('')
        : '<div style="padding:10px 2px;font-size:12px;color:var(--muted)">暂无本地备份，点上方「一键备份」立即生成。</div>';
      html += `
        <div class="mo-imp-sec" style="margin-top:10px">内置示例书库</div>
        <div class="mo-imp-item">
          <div style="flex:1;min-width:0">
            <div class="mo-imp-name">恢复墨阅内置示例文档</div>
            <div class="mo-imp-sub">重新写入 Download/MoYue/Books/墨阅示例/</div>
          </div>
          <button type="button" id="bkSeedSampleBtn" class="mo-btn sm">重新写入</button>
        </div>`;
    }

    host.innerHTML = html;
    $('bkRunMainBtn')?.addEventListener('click', () => {
      flushProgress();
      const r = callNative('exportFullBackup', false);
      if (r.ok) { haptic('confirm'); toast(`备份成功：${r.value.name}`); renderBackupSheet(); }
      else toast(r.error || '备份失败');
    });
    $('bkRunSnapBtn')?.addEventListener('click', () => {
      flushProgress();
      const r = callNative('exportFullBackup', true);
      if (r.ok) { haptic('confirm'); toast(`已保存快照：${r.value.name}`); renderBackupSheet(); }
      else toast(r.error || '备份失败');
    });
    $('bkSeedSampleBtn')?.addEventListener('click', () => {
      const r = callNative('seedSampleBooks', true);
      if (r.ok) {
        if (Array.isArray(state.shelfCfg.dismissedAuto) && state.shelfCfg.dismissedAuto.length) {
          state.shelfCfg.dismissedAuto = [];
          saveStore('shelfCfg', state.shelfCfg);
        }
        haptic('confirm');
        loadShelf({ async: true, forceRender: true });
        toast('已恢复内置示例书库');
      } else toast(r.error || '示例写入失败');
    });
    host.querySelectorAll('[data-bkpick]').forEach((b) => b.addEventListener('click', () => {
      const r = callNative('inspectBackupFile', b.getAttribute('data-bkpick'));
      if (r.ok && r.value) renderBackupSheet(r.value);
      else toast(r.error || '备份读取失败');
    }));
    if (inspectData) {
      let restoreMode = 'merge';
      $('bkModChecks').querySelectorAll('[data-bkmod]').forEach((b) => b.addEventListener('click', () => b.classList.toggle('on')));
      $('bkModeSeg').querySelectorAll('[data-bkm]').forEach((b) => b.addEventListener('click', () => {
        restoreMode = b.getAttribute('data-bkm');
        $('bkModeSeg').querySelectorAll('[data-bkm]').forEach((x) => x.classList.toggle('on', x === b));
      }));
      $('bkCancelRestore').addEventListener('click', () => renderBackupSheet());
      $('bkCommitRestore').addEventListener('click', () => {
        const picked = [];
        $('bkModChecks').querySelectorAll('[data-bkmod].on').forEach((b) => picked.push(b.getAttribute('data-bkmod')));
        if (!picked.length) { toast('请至少勾选一项要还原的内容'); return; }
        const r = callNative('restoreFullBackup', inspectData.path, restoreMode, JSON.stringify(picked));
        if (r.ok) {
          state.skipFlushOnUnload = true;
          try { localStorage.removeItem('moyue_shelfCache_v2'); } catch {}
          toast('还原完成，正在刷新数据…');
          setTimeout(() => location.reload(), 650);
        } else toast(r.error || '还原失败');
      });
    }
  }
  $('backupClose')?.addEventListener('click', closeDrawer);

  // ─── 7. 活跃态阅读计时统计 & 护眼定时提醒 (#statsSheet) ───
  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function fmtDur(sec) {
    const s = Math.max(0, Math.round(sec || 0));
    if (s < 60) return `${s} 秒`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} 分钟`;
    return `${Math.floor(m / 60)} 时 ${m % 60} 分`;
  }

  let statFlushTick = 0;
  setInterval(() => {
    const activeAuto = state.auto.active && !state.auto.paused;
    const isReading = state.view === 'reader' && state.doc && !document.hidden && state.appFocused
      && (activeAuto || (Date.now() - state.lastActiveMs < 90000));
    if (!isReading) return;
    const dk = todayKey();
    if (!state.stats || typeof state.stats !== 'object') state.stats = { daily: {}, perBook: {} };
    if (!state.stats.daily || typeof state.stats.daily !== 'object') state.stats.daily = {};
    if (!state.stats.perBook || typeof state.stats.perBook !== 'object') state.stats.perBook = {};
    state.stats.daily[dk] = state.stats.daily[dk] || { readSec: 0, wordsEst: 0 };
    state.stats.daily[dk].readSec += 1;
    state.stats.daily[dk].wordsEst += 6;
    if (!state.doc.isClipboard) {
      const np = normPath(state.doc.path);
      state.stats.perBook[np] = state.stats.perBook[np] || { readSec: 0, title: getDisplayTitleForPath(np, state.doc.name) };
      state.stats.perBook[np].readSec += 1;
      state.stats.perBook[np].title = getDisplayTitleForPath(np, state.doc.name);
    }
    state.sessionReadSec++;
    if (++statFlushTick >= 15) { statFlushTick = 0; saveStore('stats', state.stats); }

    const ecMin = Number(state.prefs.eyeCareMin || 0);
    if (ecMin > 0) {
      if (!state.eyeCareNextAt) state.eyeCareNextAt = state.sessionReadSec + ecMin * 60;
      if (state.sessionReadSec >= state.eyeCareNextAt) {
        state.eyeCareNextAt = state.sessionReadSec + ecMin * 60;
        $('eyeCareTxt').textContent = `已连续活跃阅读 ${Math.round(state.sessionReadSec / 60)} 分钟，放松一下眼睛`;
        $('eyeCarePill').classList.add('show');
        haptic('tick');
      }
    }
  }, 1000);

  $('eyeCareSnooze')?.addEventListener('click', () => {
    $('eyeCarePill').classList.remove('show');
    state.eyeCareNextAt = state.sessionReadSec + 15 * 60;
    toast('已延后 15 分钟再提醒');
  });
  $('eyeCareOk')?.addEventListener('click', () => { $('eyeCarePill').classList.remove('show'); });

  function renderStatsSheet() {
    const daily = state.stats.daily || {};
    const dk = todayKey();
    const todaySec = daily[dk]?.readSec || 0;
    let weekSec = 0, totalSec = 0, totalWords = 0;
    const days7 = [];
    for (let i = 6; i >= 0; i--) {
      const dt = new Date(Date.now() - i * 86400000);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const sec = daily[k]?.readSec || 0;
      weekSec += sec;
      days7.push({ label: k.slice(5), sec });
    }
    for (const v of Object.values(daily)) { totalSec += (v.readSec || 0); totalWords += (v.wordsEst || 0); }
    const maxSec = Math.max(60, ...days7.map((d) => d.sec));
    const topBooks = Object.entries(state.stats.perBook || {})
      .sort((a, b) => (b[1].readSec || 0) - (a[1].readSec || 0)).slice(0, 8);

    $('statsBody').innerHTML = `
      <div class="mo-kv-grid">
        <div class="mo-stat-card"><span class="mo-stat-card-k">今日活跃阅读</span><span class="mo-stat-card-v">${fmtDur(todaySec)}</span></div>
        <div class="mo-stat-card"><span class="mo-stat-card-k">近 7 天累计</span><span class="mo-stat-card-v">${fmtDur(weekSec)}</span></div>
        <div class="mo-stat-card"><span class="mo-stat-card-k">历史总时长</span><span class="mo-stat-card-v">${fmtDur(totalSec)}</span></div>
        <div class="mo-stat-card"><span class="mo-stat-card-k">累计约读字数</span><span class="mo-stat-card-v">${fmtNum(totalWords)}</span></div>
      </div>
      <div class="mo-imp-sec" style="margin-top:4px">最近 7 天趋势</div>
      <div style="display:flex;flex-direction:column;gap:6px">${days7.map((d) =>
        `<div style="display:flex;align-items:center;gap:8px;font-size:11.5px"><span style="width:42px;color:var(--muted);font-variant-numeric:tabular-nums">${d.label}</span><div class="mo-stat-rail" style="flex:1"><div class="mo-stat-fill" style="width:${Math.round((d.sec / maxSec) * 100)}%"></div></div><span style="width:58px;text-align:right;color:var(--text);font-variant-numeric:tabular-nums">${fmtDur(d.sec)}</span></div>`
      ).join('')}</div>
      <div class="mo-imp-sec" style="margin-top:6px">耗时最长书单</div>
      ${topBooks.length
        ? topBooks.map(([p, info]) => `<div class="mo-rule-row"><div class="mo-rule-main"><div class="mo-rule-name">${esc(info.title || p.split('/').pop())}</div></div><span class="mo-val">${fmtDur(info.readSec)}</span></div>`).join('')
        : '<div style="font-size:12px;color:var(--muted)">开始阅读任意本地文档后即会生成榜单。</div>'}`;
  }
  $('statsClose')?.addEventListener('click', closeDrawer);

  // ─── 7b. 独立全屏「关于墨阅」页（自动跟随当前大风格与日夜配色，严格 3 行直达与复制） ───
  const ABOUT_LINKS = [
    {
      key: 'author',
      num: '01',
      cnNum: '壹',
      tag: '作者主页',
      title: 'waw666waw666',
      desc: '作者 GitHub 主页与全部开源项目',
      shortUrl: 'github.com/waw666waw666',
      url: 'https://github.com/waw666waw666',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>',
      bhShape: '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="5.5" fill="var(--accent)"/></svg>',
    },
    {
      key: 'app',
      num: '02',
      cnNum: '贰',
      tag: '开源项目',
      title: '墨阅 MoYueReader',
      desc: '本应用完整源码、零依赖构建与版本发布',
      shortUrl: 'waw666waw666/MoYueReader',
      url: 'https://github.com/waw666waw666/MoYueReader',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5C7 4.2 10 4.5 12 6c2-1.5 5-1.8 8-0.5V19c-3-1.2-6-1-8 .5-2-1.5-5-1.7-8-.5V5.5z"/><path d="M12 6v13.5"/></svg>',
      bhShape: '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><polygon points="8,2.2 14,13.2 2,13.2" fill="var(--bh-yellow)"/></svg>',
    },
    {
      key: 'cover',
      num: '03',
      cnNum: '叁',
      tag: '封面算法',
      title: 'MoYueCoverStudio',
      desc: '独立 8 流派 × 50 封离线书封生成引擎',
      shortUrl: 'waw666waw666/MoYueCoverStudio',
      url: 'https://github.com/waw666waw666/MoYueCoverStudio',
      icon: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><circle cx="17.5" cy="17.5" r="3.5"/></svg>',
      bhShape: '<svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" fill="var(--bh-blue)"/></svg>',
    },
  ];

  const ABOUT_EXT_ICON = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"/><path d="M9 7h8v8"/></svg>';
  const ABOUT_COPY_ICON = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const ABOUT_BOOK_MARK = '<svg width="24" height="24" viewBox="0 0 28 28" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 6.5 C10.6 4.8 6.4 5.5 4 7.5 V20.5 C6.8 18.8 10.6 19 14 21"/><path d="M14 6.5 C17.4 4.8 21.6 5.5 24 7.5 V20.5 C21.2 18.8 17.4 19 14 21"/><line x1="14" y1="6.5" x2="14" y2="21" stroke="var(--accent-fg)"/></svg>';

  function openExternalUrlSafe(url) {
    const clean = String(url || '').trim();
    if (!clean) return;
    if (NB && typeof NB.openExternalUrl === 'function') {
      const r = callNative('openExternalUrl', clean);
      if (r.ok) { haptic('tick'); return; }
      copyTextSafe(clean);
      toast(r.error || '未能唤起浏览器，已自动复制链接');
      return;
    }
    try {
      const win = window.open(clean, '_blank', 'noopener,noreferrer');
      if (!win) {
        copyTextSafe(clean);
        toast('浏览器拦截了弹窗，已复制链接');
      }
    } catch {
      copyTextSafe(clean);
      toast('已复制链接到剪贴板');
    }
  }

  function buildAboutHeroHtml(styleId) {
    const ver = 'v3.0.0';
    if (styleId === 'sketch') {
      return `
        <div class="mo-ab-hero st-sketch">
          <span class="mo-ab-sk-tape" aria-hidden="true"></span>
          <div class="mo-ab-sk-mark">${ABOUT_BOOK_MARK}</div>
          <div class="mo-ab-sk-title">墨阅手账</div>
          <div class="mo-ab-sk-sub">MoYueReader · ${ver}</div>
          <svg class="mo-ab-sk-wave" viewBox="0 0 200 10" preserveAspectRatio="none" fill="none" aria-hidden="true">
            <path d="M2 6 Q 26 1.5 50 5.2 T 100 5 T 150 5.2 T 198 4.4" stroke="var(--accent)" stroke-width="1.5" stroke-linecap="round"/>
          </svg>
          <div class="mo-ab-sk-desc">一页素纸，安放所有离线文字</div>
          <div class="mo-ab-meta-bar">
            <span>零联网权限</span><i>·</i><span>8 流派 400 封</span><i>·</i><span>MIT 开源</span>
          </div>
        </div>`;
    }
    if (styleId === 'stamp_journal') {
      return `
        <div class="mo-ab-stamp-wrap">
          <div class="mo-ab-hero st-stamp_journal">
            <div class="mo-ab-st-frame">
              <div class="mo-ab-st-postmark" aria-hidden="true"><span>MOYUE</span><strong>${ver}</strong></div>
              <div class="mo-ab-st-kicker">MOYUE ARCHIVE · NO.300</div>
              <div class="mo-ab-st-title">墨阅 · 藏书邮册</div>
              <div class="mo-ab-st-rule" aria-hidden="true"><span></span><i>◇</i><span></span></div>
              <div class="mo-ab-st-desc">纯本地离线 Markdown 阅读器</div>
              <div class="mo-ab-meta-bar">
                <span>零联网权限</span><i>·</i><span>8 流派 400 封</span><i>·</i><span>MIT 开源</span>
              </div>
            </div>
          </div>
        </div>`;
    }
    if (styleId === 'song_classic') {
      return `
        <div class="mo-ab-hero st-song_classic">
          <div class="mo-ab-song-fishtail" aria-hidden="true"><span></span><i></i><span></span></div>
          <div class="mo-ab-song-core">
            <div class="mo-ab-song-kicker">卷尾牌记</div>
            <div class="mo-ab-song-title-row">
              <span class="mo-ab-song-title">墨阅藏书</span>
              <span class="mo-ab-song-seal" aria-hidden="true">墨阅</span>
            </div>
            <div class="mo-ab-song-desc">素纸墨韵 · 零依赖纯本地离线读本</div>
            <div class="mo-ab-meta-bar">
              <span>${ver}</span><i>·</i><span>零联网权限</span><i>·</i><span>MIT 开源</span>
            </div>
          </div>
          <div class="mo-ab-song-fishtail flip" aria-hidden="true"><span></span><i></i><span></span></div>
        </div>`;
    }
    if (styleId === 'eink_retro') {
      return `
        <div class="mo-ab-hero st-eink_retro">
          <div class="mo-ab-eink-drop" aria-hidden="true">墨</div>
          <div class="mo-ab-eink-title">墨阅 MoYueReader</div>
          <div class="mo-ab-eink-sub">${ver} · 零依赖纯离线阅读器</div>
          <div class="mo-ab-eink-orn" aria-hidden="true"><span></span><i>◆</i><span></span></div>
          <div class="mo-ab-meta-bar">
            <span>零联网权限</span><i>·</i><span>8 流派 400 封</span><i>·</i><span>MIT 开源</span>
          </div>
        </div>`;
    }
    if (styleId === 'brutal') {
      return `
        <div class="mo-ab-hero st-brutal">
          <div class="mo-ab-br-bar">
            <span>MOYUE READER // ${ver.toUpperCase()}</span>
            <span class="mo-ab-br-tag">MIT</span>
          </div>
          <div class="mo-ab-br-body">
            <div class="mo-ab-br-title">墨阅 MOYUE</div>
            <div class="mo-ab-br-sub">零依赖 · 纯离线 · Markdown 专注阅读器</div>
            <div class="mo-ab-meta-bar">
              <span>零联网权限</span><i>/</i><span>8 流派 400 封</span><i>/</i><span>7 套开源字体</span>
            </div>
          </div>
        </div>`;
    }
    if (styleId === 'industrial') {
      return `
        <div class="mo-ab-hero st-industrial">
          <div class="mo-ab-ind-ruler" aria-hidden="true"></div>
          <div class="mo-ab-ind-top">
            <span>MODEL MY-R300 · ${ver.toUpperCase()}</span>
            <span class="mo-ab-ind-led"><i class="mo-ab-ind-dot"></i>OFFLINE</span>
          </div>
          <div class="mo-ab-ind-title">墨阅 <span class="mo-ab-ind-en">MOYUE READER</span></div>
          <div class="mo-ab-ind-desc">零外部依赖纯离线 Markdown 阅读仪器</div>
          <div class="mo-ab-ind-specs">
            <div class="mo-ab-ind-cell"><strong>0</strong><span>外部联网</span></div>
            <div class="mo-ab-ind-cell"><strong>8×50</strong><span>流派书封</span></div>
            <div class="mo-ab-ind-cell"><strong>MIT</strong><span>开源协议</span></div>
          </div>
        </div>`;
    }
    if (styleId === 'bauhaus') {
      return `
        <div class="mo-ab-hero st-bauhaus">
          <div class="mo-ab-bh-stripe" aria-hidden="true"><i></i><i></i><i></i></div>
          <div class="mo-ab-bh-body">
            <div class="mo-ab-bh-top">
              <div class="mo-ab-bh-title">墨阅 MOYUE</div>
              <span class="mo-ab-bh-ver">${ver}</span>
            </div>
            <div class="mo-ab-bh-desc">形式追随阅读 · 零依赖纯离线 Markdown 阅读器</div>
            <div class="mo-ab-bh-grid">
              <span>零联网权限</span>
              <span>8 流派 400 封</span>
              <span>MIT 开源</span>
            </div>
          </div>
        </div>`;
    }
    return `
      <div class="mo-ab-hero st-minimal">
        <div class="mo-ab-min-mark">${ABOUT_BOOK_MARK}</div>
        <div class="mo-ab-min-title">墨阅 MoYueReader</div>
        <div class="mo-ab-min-sub">零依赖 · 纯离线 · Markdown 专注阅读器 · ${ver}</div>
        <div class="mo-ab-min-stats">
          <div class="mo-ab-min-stat"><strong>0</strong><span>外部联网</span></div>
          <div class="mo-ab-min-stat"><strong>8×50</strong><span>流派书封</span></div>
          <div class="mo-ab-min-stat"><strong>MIT</strong><span>开源协议</span></div>
        </div>
      </div>`;
  }

  function renderAboutSheet() {
    const host = $('aboutBody');
    if (!host) return;
    const styleObj = getActiveStyleObj();
    const sid = styleObj.id;
    host.setAttribute('data-about-style', sid);

    const linkCardsHtml = ABOUT_LINKS.map((item, idx) => {
      let leadHtml = '';
      if (sid === 'minimal' || sid === 'sketch') leadHtml = item.icon;
      else if (sid === 'bauhaus') leadHtml = item.bhShape;
      else if (sid === 'song_classic') leadHtml = esc(item.cnNum);
      else leadHtml = esc(item.num);
      return `
        <div class="mo-ab-link-card" data-ab-idx="${idx}" data-ab-key="${esc(item.key)}">
          <div class="mo-ab-link-top" data-ab-open="${esc(item.url)}" role="button" tabindex="0">
            <span class="mo-ab-link-num" aria-hidden="true">${leadHtml}</span>
            <span class="mo-ab-link-title">${esc(item.title)}</span>
            <span class="mo-ab-link-tag">${esc(item.tag)}</span>
          </div>
          <div class="mo-ab-link-desc" data-ab-open="${esc(item.url)}">${esc(item.desc)}</div>
          <div class="mo-ab-link-bot">
            <button type="button" class="mo-ab-link-url" data-ab-open="${esc(item.url)}">${esc(item.shortUrl)}</button>
            <div class="mo-ab-link-acts">
              <button type="button" class="mo-btn sm mo-ab-act-copy" data-ab-copy="${esc(item.url)}" aria-label="复制 ${esc(item.title)} 链接">${ABOUT_COPY_ICON}<span>复制</span></button>
              <button type="button" class="mo-btn sm mo-ab-act-go" data-ab-open="${esc(item.url)}" aria-label="直达 ${esc(item.title)}">${ABOUT_EXT_ICON}<span>直达</span></button>
            </div>
          </div>
        </div>`;
    }).join('');

    const secTitle = sid === 'song_classic' ? '作者与开源经纬' : '主页与开源仓库';
    host.innerHTML = `
      ${buildAboutHeroHtml(sid)}
      <div class="mo-ab-sec-hd">
        <span>${secTitle}</span>
        <span>点击直达或一键复制</span>
      </div>
      <div class="mo-ab-links">${linkCardsHtml}</div>
      <div class="mo-ab-foot">MIT 开源 · 内置 7 套 SIL OFL 字体 · 纯本地离线</div>`;

    host.querySelectorAll('[data-ab-copy]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const u = btn.getAttribute('data-ab-copy');
        if (!u) return;
        copyTextSafe(u);
        haptic('tick');
        toast(`已复制链接：${u.replace(/^https?:\/\//, '')}`);
      });
    });
    host.querySelectorAll('[data-ab-open]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const u = btn.getAttribute('data-ab-open');
        if (u) openExternalUrlSafe(u);
      });
    });
  }

  $('settingsAboutBtn')?.addEventListener('click', () => openDrawer('about', 'settings'));
  $('aboutClose')?.addEventListener('click', closeDrawer);

  // ─── 8. 统一书架分组管理（含全部固定首位 + 系统/自动/导入目录统一改名、拖拽排序、上下移与删除） ───
  const DRAG_GRIP_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="8" x2="19" y2="8"/><line x1="5" y1="12" x2="19" y2="12"/><line x1="5" y1="16" x2="19" y2="16"/></svg>';

  function collectBindableFolders() {
    const map = new Map();
    const add = (p, label) => {
      const np = normPath(p);
      if (!np || map.has(np)) return;
      map.set(np, label || np.split('/').pop() || np);
    };
    for (const d of (state.shelfCfg.shelfDirs || [])) add(d.path, d.label);
    for (const r of (state.roots || [])) add(r.path, r.label);
    for (const b of (state.shelfBooks || [])) {
      if (b.dirPath) add(b.dirPath, b.dirName || b.dirPath.split('/').pop());
    }
    return Array.from(map.entries()).map(([path, label]) => ({ path, label }));
  }

  function commitShelfTabOrder(nextKeys) {
    const clean = [...new Set((nextKeys || []).map((x) => String(x || '').trim()).filter(Boolean))];
    state.shelfCfg.tabOrder = clean;
    const rank = new Map();
    clean.forEach((k, i) => rank.set(k, i));
    // 同步对齐 collections 与 shelfDirs 的相对顺序，确保全应用各入口排序一致
    state.collections = (state.collections || []).slice().sort((a, b) => {
      const ia = rank.has(`col:${a.id}`) ? rank.get(`col:${a.id}`) : 99999;
      const ib = rank.has(`col:${b.id}`) ? rank.get(`col:${b.id}`) : 99999;
      return ia - ib;
    });
    state.shelfCfg.shelfDirs = (state.shelfCfg.shelfDirs || []).slice().sort((a, b) => {
      const ia = rank.has(`dir:${normPath(a.path)}`) ? rank.get(`dir:${normPath(a.path)}`) : 99999;
      const ib = rank.has(`dir:${normPath(b.path)}`) ? rank.get(`dir:${normPath(b.path)}`) : 99999;
      return ia - ib;
    });
    saveStore('collections', state.collections);
    saveStore('shelfCfg', state.shelfCfg);
    renderShelf();
    renderCollectionSheet();
  }

  function bindCollectionDragSort(hostEl, curKeys) {
    if (!hostEl) return;
    hostEl.querySelectorAll('.mo-col-drag').forEach((grip) => {
      grip.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        const card = grip.closest('.mo-col-card');
        if (!card) return;
        const fromIdx = Number(card.getAttribute('data-col-idx'));
        if (!Number.isFinite(fromIdx) || fromIdx < 0 || curKeys.length <= 1) return;
        e.preventDefault();
        grip.setPointerCapture?.(e.pointerId);
        const rect = card.getBoundingClientRect();
        const offsetY = e.clientY - rect.top;
        const ghost = card.cloneNode(true);
        ghost.classList.add('mo-col-ghost');
        ghost.style.width = `${rect.width}px`;
        ghost.style.left = `${rect.left}px`;
        ghost.style.top = `${rect.top}px`;
        document.body.appendChild(ghost);
        card.classList.add('dragging-src');
        haptic('tick');

        let targetIdx = fromIdx;
        const cards = Array.from(hostEl.querySelectorAll('.mo-col-card'));
        const clearHints = () => cards.forEach((c) => c.classList.remove('drop-before', 'drop-after'));

        const onMove = (ev) => {
          ghost.style.top = `${ev.clientY - offsetY}px`;
          clearHints();
          let nextIdx = fromIdx;
          for (let i = 0; i < cards.length; i++) {
            const r = cards[i].getBoundingClientRect();
            const mid = r.top + r.height * 0.5;
            if (ev.clientY < mid) {
              nextIdx = i;
              if (i !== fromIdx) cards[i].classList.add('drop-before');
              break;
            }
            nextIdx = i;
          }
          if (ev.clientY >= cards[cards.length - 1].getBoundingClientRect().top + cards[cards.length - 1].getBoundingClientRect().height * 0.5) {
            nextIdx = cards.length - 1;
            if (nextIdx !== fromIdx) cards[nextIdx].classList.add('drop-after');
          }
          if (nextIdx !== targetIdx) {
            targetIdx = nextIdx;
            haptic('tick');
          }
        };

        const finish = (cancelled) => {
          grip.removeEventListener('pointermove', onMove);
          grip.removeEventListener('pointerup', onUp);
          grip.removeEventListener('pointercancel', onCancel);
          clearHints();
          card.classList.remove('dragging-src');
          ghost.remove();
          if (!cancelled && targetIdx !== fromIdx) {
            const nextKeys = curKeys.slice();
            const [moved] = nextKeys.splice(fromIdx, 1);
            nextKeys.splice(targetIdx, 0, moved);
            haptic('confirm');
            commitShelfTabOrder(nextKeys);
          }
        };
        const onUp = () => finish(false);
        const onCancel = () => finish(true);
        grip.addEventListener('pointermove', onMove);
        grip.addEventListener('pointerup', onUp);
        grip.addEventListener('pointercancel', onCancel);
      });
    });
  }

  function renderCollectionSheet() {
    const host = $('colListHost');
    if (!host) return;
    const hiddenSet = new Set(state.shelfCfg.hidden || []);
    const favSet = new Set(state.shelfCfg.pinned || []);
    const visibleRaw = (state.shelfBooks || []).filter((b) => !hiddenSet.has(normPath(b.path)));
    const activeBooks = typeof app.dedupShelfBooks === 'function' ? app.dedupShelfBooks(visibleRaw, favSet) : visibleRaw;
    const items = typeof app.getShelfTabItems === 'function' ? app.getShelfTabItems(activeBooks) : [];
    const curKeys = items.map((it) => it.key);
    const dismissedCnt = (state.shelfCfg.dismissedAuto || []).length + (state.shelfCfg.hiddenTabs || []).length;

    let html = `
      <div class="mo-col-pin" data-col-key="all">
        <span class="mo-col-pin-tag">固定首位</span>
        <div class="mo-col-pin-main">
          <div class="mo-col-name">全部（${activeBooks.length}）</div>
          <div class="mo-col-sub">始终固定在书架第一位 · 长按书架任意分组标签均可直达此页管理与排序</div>
        </div>
      </div>`;

    if (items.length) {
      html += items.map((it, idx) => {
        const isFirst = idx === 0;
        const isLast = idx === items.length - 1;
        return `
          <div class="mo-col-card" data-col-key="${esc(it.key)}" data-col-idx="${idx}">
            <div class="mo-col-top">
              <button type="button" class="mo-col-drag" aria-label="拖动调整顺序">${DRAG_GRIP_SVG}</button>
              <div class="mo-col-head">
                <span class="mo-col-name">${esc(it.label)}</span>
                <span class="mo-col-badge kind-${esc(it.kind)}">${esc(it.badge)}</span>
                <span class="mo-col-cnt">${it.count} 本</span>
              </div>
              <div class="mo-col-ord">
                <button type="button" class="mo-btn sm mo-col-step" data-col-up="${idx}"${isFirst ? ' disabled' : ''} aria-label="上移">↑</button>
                <button type="button" class="mo-btn sm mo-col-step" data-col-down="${idx}"${isLast ? ' disabled' : ''} aria-label="下移">↓</button>
              </div>
            </div>
            <div class="mo-col-sub-row">
              <span class="mo-col-sub">${esc(it.desc || '')}</span>
              ${it.folderPath ? `<button type="button" class="mo-col-copy" data-copydir="${esc(it.folderPath)}">复制路径</button>` : ''}
            </div>
            <div class="mo-col-bot">
              <div class="mo-col-acts">
                ${it.canBind ? `<button type="button" class="mo-btn sm" data-bindkey="${esc(it.key)}">关联目录</button>` : ''}
                <button type="button" class="mo-btn sm" data-renkey="${esc(it.key)}">改名</button>
                <button type="button" class="mo-btn sm danger" data-delkey="${esc(it.key)}">删除</button>
              </div>
            </div>
          </div>`;
      }).join('');
    } else {
      html += '<div style="padding:14px 4px;font-size:12px;color:var(--muted)">暂无其他分组，上方输入任意名称点击「新建」，或长按书架标签即可管理。</div>';
    }

    if (dismissedCnt > 0) {
      html += `
        <div class="mo-col-restore">
          <span>已移除 ${dismissedCnt} 个自动/内置书架标签</span>
          <button type="button" id="colRestoreSysBtn" class="mo-btn sm">恢复默认标签</button>
        </div>`;
    }

    host.innerHTML = html;

    // 拖拽抓手、复制目录路径与上下移按钮
    bindCollectionDragSort(host, curKeys);
    host.querySelectorAll('[data-copydir]').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const rawP = normPath(b.getAttribute('data-copydir') || '');
      if (!rawP) return;
      const sdPath = rawP.replace(/^\/storage\/emulated\/0/, '/sdcard');
      copyTextSafe(sdPath);
      haptic('tick');
      toast(`已复制目录路径：${sdPath}`);
    }));
    host.querySelectorAll('[data-col-up]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.getAttribute('data-col-up'));
      if (idx <= 0 || idx >= curKeys.length) return;
      const next = curKeys.slice();
      [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
      haptic('tick');
      commitShelfTabOrder(next);
    }));
    host.querySelectorAll('[data-col-down]').forEach((b) => b.addEventListener('click', () => {
      const idx = Number(b.getAttribute('data-col-down'));
      if (idx < 0 || idx >= curKeys.length - 1) return;
      const next = curKeys.slice();
      [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
      haptic('tick');
      commitShelfTabOrder(next);
    }));

    // 关联目录（自定义分组与自动分组通用）
    host.querySelectorAll('[data-bindkey]').forEach((b) => b.addEventListener('click', () => {
      const key = b.getAttribute('data-bindkey') || '';
      const it = items.find((x) => x.key === key);
      const item = it && it.ref;
      if (!item) return;
      if (!state.roots.length) loadRoots();
      const folders = collectBindableFolders();
      const boundSet = new Set((Array.isArray(item.dirs) ? item.dirs : []).map(normPath));
      if (!folders.length) { toast('暂无可关联文件夹，请先导入目录'); return; }
      openCustomModal({
        title: `为「${item.name}」关联文件夹`,
        desc: '选中文件夹后，其下所有书籍会自动扫描并落入此分组（再次点选可取消关联）。',
        buttons: [
          ...folders.map((f) => {
            const on = boundSet.has(f.path);
            return {
              label: `${on ? '✓ 已关联：' : '+ 关联：'}${f.label}`,
              primary: on,
              onClick: () => {
                const nextDirs = Array.isArray(item.dirs) ? item.dirs.map(normPath) : [];
                if (on) {
                  item.dirs = nextDirs.filter((x) => x !== f.path);
                  saveStore('collections', state.collections);
                  renderCollectionSheet(); renderShelf();
                  toast(`已取消关联「${f.label}」`);
                } else {
                  item.dirs = [...new Set([...nextDirs, f.path])];
                  saveStore('collections', state.collections);
                  const sDirs = state.shelfCfg.shelfDirs || [];
                  const isDefault = f.path.includes('/Download/MoYue/Books');
                  if (!isDefault && !sDirs.some((d) => normPath(d.path) === f.path)) {
                    sDirs.push({ path: f.path, label: f.label });
                    state.shelfCfg.shelfDirs = sDirs;
                    saveStore('shelfCfg', state.shelfCfg);
                  }
                  state.shelfFilter = `col:${item.id}`;
                  loadShelf({ async: true, forceRender: true, onDone: () => renderCollectionSheet() });
                  renderCollectionSheet(); renderShelf();
                  toast(`已将「${f.label}」落入分组「${item.name}」`);
                }
              },
            };
          }),
          { label: '完成' },
        ],
      });
    }));

    // 统一改名（自定义分组 / 自动分组 / 导入文件夹 / 收藏 / 默认书架 均可改名）
    host.querySelectorAll('[data-renkey]').forEach((b) => b.addEventListener('click', () => {
      const key = b.getAttribute('data-renkey') || '';
      const it = items.find((x) => x.key === key);
      if (!it) return;
      const desc = it.kind === 'dir'
        ? `仅修改书架显示名，不会改动手机原文件夹：${it.desc}`
        : (it.kind === 'auto'
          ? '改名后原匹配书籍全部保留，不会丢失。'
          : '该分组下的书籍归属自动保留。');
      openCustomModal({
        title: `重命名「${it.label}」`,
        desc,
        input: true,
        inputValue: it.label,
        inputPlaceholder: '输入新的分组显示名称',
        buttons: [
          {
            label: '保存名称',
            primary: true,
            onClick: (v) => {
              const nextName = String(v || '').trim();
              if (!nextName || nextName === it.label) return;
              if (it.kind === 'col' || it.kind === 'auto') {
                it.ref.name = nextName;
                saveStore('collections', state.collections);
              } else if (it.kind === 'dir') {
                it.ref.label = nextName;
                saveStore('shelfCfg', state.shelfCfg);
              } else if (it.kind === 'fav' || it.kind === 'default') {
                state.shelfCfg.tabLabels = state.shelfCfg.tabLabels || {};
                state.shelfCfg.tabLabels[it.key] = nextName;
                saveStore('shelfCfg', state.shelfCfg);
              }
              haptic('confirm');
              renderShelf();
              renderCollectionSheet();
              toast(`已重命名为「${nextName}」`);
            },
          },
          { label: '取消' },
        ],
      });
    }));

    // 统一删除（所有非「全部」项均可删除并支持 4 秒撤回，绝不删手机原文件）
    host.querySelectorAll('[data-delkey]').forEach((b) => b.addEventListener('click', () => {
      const key = b.getAttribute('data-delkey') || '';
      const it = items.find((x) => x.key === key);
      if (!it) return;
      const prevOrder = (state.shelfCfg.tabOrder || []).slice();
      const prevFilter = state.shelfFilter;

      if (it.kind === 'col' || it.kind === 'auto') {
        const cIdx = (state.collections || []).findIndex((c) => c.id === it.ref.id);
        if (cIdx < 0) return;
        const removed = state.collections.splice(cIdx, 1)[0];
        if (removed.autoKey) {
          state.shelfCfg.dismissedAuto = [...new Set([...(state.shelfCfg.dismissedAuto || []), removed.autoKey])];
        }
        state.shelfCfg.tabOrder = prevOrder.filter((k) => k !== key);
        if (state.shelfFilter === key) state.shelfFilter = 'all';
        saveStore('collections', state.collections);
        saveStore('shelfCfg', state.shelfCfg);
        renderShelf(); renderCollectionSheet();
        toast(`已删除分组「${removed.name}」`, {
          onUndo: () => {
            state.collections.splice(cIdx, 0, removed);
            if (removed.autoKey) {
              state.shelfCfg.dismissedAuto = (state.shelfCfg.dismissedAuto || []).filter((x) => x !== removed.autoKey);
            }
            state.shelfCfg.tabOrder = prevOrder;
            state.shelfFilter = prevFilter;
            saveStore('collections', state.collections);
            saveStore('shelfCfg', state.shelfCfg);
            renderShelf(); renderCollectionSheet();
          },
        });
      } else if (it.kind === 'dir') {
        const dp = normPath(it.ref.path);
        const dIdx = (state.shelfCfg.shelfDirs || []).findIndex((d) => normPath(d.path) === dp);
        if (dIdx < 0) return;
        const removed = state.shelfCfg.shelfDirs.splice(dIdx, 1)[0];
        state.shelfCfg.tabOrder = prevOrder.filter((k) => k !== key);
        if (state.shelfFilter === key || normPath(state.shelfFilter) === dp) state.shelfFilter = 'all';
        saveStore('shelfCfg', state.shelfCfg);
        loadShelf(); renderCollectionSheet();
        toast(`已从书架移除「${removed.label}」（原文件未删）`, {
          onUndo: () => {
            state.shelfCfg.shelfDirs.splice(dIdx, 0, removed);
            state.shelfCfg.tabOrder = prevOrder;
            state.shelfFilter = prevFilter;
            saveStore('shelfCfg', state.shelfCfg);
            loadShelf(); renderCollectionSheet();
          },
        });
      } else if (it.kind === 'fav' || it.kind === 'default') {
        state.shelfCfg.hiddenTabs = [...new Set([...(state.shelfCfg.hiddenTabs || []), it.key])];
        state.shelfCfg.tabOrder = prevOrder.filter((k) => k !== key);
        if (state.shelfFilter === it.key) state.shelfFilter = 'all';
        saveStore('shelfCfg', state.shelfCfg);
        renderShelf(); renderCollectionSheet();
        toast(`已移除书架标签「${it.label}」`, {
          onUndo: () => {
            state.shelfCfg.hiddenTabs = (state.shelfCfg.hiddenTabs || []).filter((x) => x !== it.key);
            state.shelfCfg.tabOrder = prevOrder;
            state.shelfFilter = prevFilter;
            saveStore('shelfCfg', state.shelfCfg);
            renderShelf(); renderCollectionSheet();
          },
        });
      }
    }));

    $('colRestoreSysBtn')?.addEventListener('click', () => {
      state.shelfCfg.dismissedAuto = [];
      state.shelfCfg.hiddenTabs = [];
      saveStore('shelfCfg', state.shelfCfg);
      haptic('confirm');
      renderShelf();
      renderCollectionSheet();
      toast('已恢复全部自动与内置书架标签');
    });

    // 若从书架长按某分组标签跳转而来，自动定位并脉冲高亮该行
    if (state.focusCollectionKey) {
      const targetKey = state.focusCollectionKey;
      state.focusCollectionKey = '';
      requestAnimationFrame(() => {
        const el = host.querySelector(`[data-col-key="${CSS.escape(targetKey)}"]`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.classList.remove('mo-row-flash');
          void el.offsetWidth;
          el.classList.add('mo-row-flash');
        }
      });
    }
  }
  $('colClose')?.addEventListener('click', closeDrawer);
  $('colAddBtn')?.addEventListener('click', () => {
    const name = ($('colNewInput')?.value || '').trim();
    if (!name) { toast('请输入分组名称'); return; }
    if (name === '.' || name === '..' || name.startsWith('.') || /[\\/:*?"<>|]/.test(name)) {
      toast('分组名不能以点开头或包含 / \\ : * ? " < > |');
      return;
    }
    if (state.collections.some((c) => c.name === name)) { toast('已存在同名分组'); return; }
    let createdDir = '';
    let relPath = '';
    if (NB && typeof NB.createBooksFolder === 'function') {
      const r = callNative('createBooksFolder', name);
      if (!r.ok) {
        toast(r.error || '创建分组文件夹失败');
        return;
      }
      if (r.value && r.value.path) {
        createdDir = normPath(r.value.path);
        relPath = r.value.relPath || `Download/MoYue/Books/${name}`;
      }
    }
    const newId = `c_${Date.now()}`;
    state.collections.push({ id: newId, name, dirs: createdDir ? [createdDir] : [] });
    state.shelfCfg.tabOrder = [...new Set([...(state.shelfCfg.tabOrder || []), `col:${newId}`])];
    saveStore('collections', state.collections);
    saveStore('shelfCfg', state.shelfCfg);
    $('colNewInput').value = '';
    // 若目录页已加载，下次切回时自动刷新出刚建好的真实子文件夹
    state.treeData = null;
    renderCollectionSheet(); renderShelf();
    haptic('confirm');
    toast(createdDir ? `已新建分组并建好目录：${relPath}` : `已新建分组「${name}」`);
  });

  // 书架批量管理
  $('bookBatchBtn')?.addEventListener('click', () => {
    const p = state.editingBookPath;
    state.drawer = '';
    state.batchMode = true;
    state.batchPicked.clear();
    if (p) state.batchPicked.add(normPath(p));
    syncChrome(); renderShelf();
    toast('已进入批量管理，点击书封多选');
  });
  $('batchExitBtn')?.addEventListener('click', () => { state.batchMode = false; state.batchPicked.clear(); renderShelf(); });
  $('batchFavBtn')?.addEventListener('click', () => {
    const list = Array.from(state.batchPicked);
    if (!list.length) return;
    for (const p of list) {
      if (!(state.shelfCfg.pinned || []).includes(p)) state.shelfCfg.pinned.unshift(p);
    }
    saveStore('shelfCfg', state.shelfCfg);
    state.batchMode = false; state.batchPicked.clear(); renderShelf();
    toast(`已批量收藏 ${list.length} 本`);
  });
  $('batchHideBtn')?.addEventListener('click', () => {
    const list = Array.from(state.batchPicked);
    if (!list.length) return;
    for (const p of list) {
      if (!(state.shelfCfg.hidden || []).includes(p)) state.shelfCfg.hidden.push(p);
    }
    saveStore('shelfCfg', state.shelfCfg);
    state.batchMode = false; state.batchPicked.clear(); renderShelf();
    toast(`已隐藏 ${list.length} 本（可在回收站恢复）`, {
      onUndo: () => {
        const rm = new Set(list);
        state.shelfCfg.hidden = (state.shelfCfg.hidden || []).filter((x) => !rm.has(x));
        saveStore('shelfCfg', state.shelfCfg); renderShelf();
      },
    });
  });
  $('batchColBtn')?.addEventListener('click', () => {
    const list = Array.from(state.batchPicked);
    if (!list.length) return;
    if (!state.collections.length) { openDrawer('collection'); toast('请先新建一个自定义分组'); return; }
    openCustomModal({
      title: `将 ${list.length} 本书分配到分组`,
      desc: '选择目标分组（支持一本书归属多个分组）',
      buttons: [
        ...state.collections.map((c) => ({
          label: `加入「${c.name}」`,
          onClick: () => {
            state.shelfCfg.bookCols = state.shelfCfg.bookCols || {};
            for (const p of list) {
              const arr = state.shelfCfg.bookCols[p] || [];
              if (!arr.includes(c.id)) state.shelfCfg.bookCols[p] = [...arr, c.id];
            }
            saveStore('shelfCfg', state.shelfCfg);
            state.batchMode = false; state.batchPicked.clear(); renderShelf();
            toast(`已加入分组「${c.name}」`);
          },
        })),
        { label: '取消' },
      ],
    });
  });

  // ─── 9. 书签批注编辑 + 一键导出整书 Markdown 笔记 ───
  let editingNoteBmId = '', pendingNoteExcerpt = '';
  function openNoteEditor(bmId) {
    const bm = state.bookmarks.find((x) => x.id === bmId);
    if (!bm) return;
    editingNoteBmId = bmId; pendingNoteExcerpt = '';
    $('noteExcerptBox').textContent = bm.excerpt || '（无摘录）';
    $('noteInput').value = bm.note || '';
    state.drawer = 'note'; syncChrome();
    setTimeout(() => $('noteInput').focus(), 80);
  }
  function openNoteForSelection(excerpt) {
    editingNoteBmId = ''; pendingNoteExcerpt = excerpt;
    $('noteExcerptBox').textContent = excerpt;
    $('noteInput').value = '';
    state.drawer = 'note'; syncChrome();
    setTimeout(() => $('noteInput').focus(), 80);
  }
  $('noteClose')?.addEventListener('click', () => { state.drawer = ''; syncChrome(); });
  $('noteGrab')?.addEventListener('click', () => { state.drawer = ''; syncChrome(); });
  $('noteCancelBtn')?.addEventListener('click', () => { state.drawer = ''; syncChrome(); });
  $('noteSaveBtn')?.addEventListener('click', () => {
    const note = ($('noteInput').value || '').trim();
    if (editingNoteBmId) {
      const bm = state.bookmarks.find((x) => x.id === editingNoteBmId);
      if (bm) bm.note = note;
      saveStore('bookmarks', state.bookmarks);
      state.drawer = ''; syncChrome(); renderTocDrawer(); toast('批注已保存');
    } else if (state.doc && pendingNoteExcerpt) {
      state.bookmarks.unshift({
        id: `bm-${Date.now()}`, path: normPath(state.doc.path), name: state.doc.name,
        chapter: curChapter(), excerpt: pendingNoteExcerpt, note,
        largeChIdx: state.doc.isLarge ? state.largeChIdx : undefined,
        ratio: Math.round(state.progress * 10000) / 10000, createdAt: Date.now(),
      });
      saveStore('bookmarks', state.bookmarks);
      state.drawer = ''; syncChrome(); updateMeta(); haptic('confirm');
      toast(note ? '已保存摘录与批注' : '已摘录为书签');
    }
  });

  $('exportNotesBtn')?.addEventListener('click', () => {
    if (!state.doc) return;
    const np = normPath(state.doc.path);
    const bms = state.bookmarks.filter((b) => normPath(b.path) === np).sort((a, b) => a.ratio - b.ratio);
    if (!bms.length) { toast('本书暂无书签或批注'); return; }
    const title = getDisplayTitleForPath(np, state.doc.name);
    let md = `# 《${title}》读书笔记\n\n> 导出自墨阅 · 共 ${bms.length} 条摘录与批注\n\n`;
    let lastCh = '';
    for (const bm of bms) {
      if (bm.chapter && bm.chapter !== lastCh) { md += `## ${bm.chapter}\n\n`; lastCh = bm.chapter; }
      md += `> ${bm.excerpt}\n\n`;
      if (bm.note) md += `- **批注**：${bm.note}\n`;
      md += `- *位置 ${(bm.ratio * 100).toFixed(1)}% · ${fmtTime(bm.createdAt)}*\n\n`;
    }
    openCustomModal({
      title: `导出《${title}》笔记（${bms.length} 条）`,
      desc: '格式为标准 Markdown，不修改原书籍文件。',
      buttons: [
        {
          label: '保存到 Download/MoYue/读书笔记/', primary: true, onClick: () => {
            const r = callNative('exportSafeFile', '读书笔记', `${title}_笔记.md`, md);
            toast(r.ok ? `已保存：${r.value.name}` : (r.error || '保存失败'));
          },
        },
        { label: '复制到剪贴板', onClick: () => { copyTextSafe(md); toast('已复制整书笔记'); } },
        { label: '取消' },
      ],
    });
  });

  // ─── 10. 剪贴板直接当书看 + 专属一键保存为本地 MD ───
  function suggestClipboardFileName(rawContent) {
    const fmTitle = String(state.parsed?.fm?.title || '').trim();
    let base = fmTitle;
    if (!base) {
      const lines = String(rawContent || '').split(/\r?\n/);
      for (const raw of lines) {
        const s = raw.trim();
        if (!s || s === '---' || /^```/.test(s)) continue;
        const clean = s
          .replace(/^#{1,6}\s+/, '')
          .replace(/^[>*\-•\d.)、．\s]+/, '')
          .replace(/^[【\[《「『“"]|[】\]》」』”"]$/g, '')
          .trim();
        if (clean.length >= 2) { base = clean.slice(0, 22); break; }
      }
    }
    base = String(base || '').replace(/[\\/:*?"<>|\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    while (base.startsWith('.')) base = base.slice(1).trim();
    if (!base) {
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      base = `剪贴板文档-${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
    }
    return /\.(?:md|markdown|txt)$/i.test(base) ? base : `${base}.md`;
  }

  function downloadMarkdownFallback(fileName, content) {
    try {
      const blob = new Blob([String(content || '')], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
      return true;
    } catch {
      return false;
    }
  }

  function promptSaveClipboardDoc() {
    const doc = state.doc;
    if (!doc || !doc.isClipboard) return;
    const content = String(doc.content || '');
    if (!content.trim()) { toast('当前剪贴板内容为空'); return; }
    const defName = suggestClipboardFileName(content);
    const plat = (NB && typeof NB.getPlatformInfo === 'function') ? callNative('getPlatformInfo') : { ok: false };
    const isDemoMode = Boolean(!NB || (plat.ok && plat.value && plat.value.demoMode));
    const desc = isDemoMode
      ? '保存到当前浏览器的演示书架，也可直接下载 .md 文件到本地。'
      : '保存至 Download/MoYue/Books/Import/ 并自动加入书架，当前阅读进度与书签会一并保留。';
    const buttons = [
      {
        label: isDemoMode ? '保存到演示书架' : '保存到书架（Import 目录）',
        primary: true,
        onClick: (rawVal) => {
          let name = String(rawVal || defName).trim();
          if (!name) name = defName;
          if (!/\.(?:md|markdown|txt)$/i.test(name)) name += '.md';
          const r = callNative('saveDocCopy', '__import__', name, content);
          if (!r.ok || !r.value || !r.value.path) {
            toast(r.error || '保存失败，请检查存储权限');
            return;
          }
          const newPath = normPath(r.value.path);
          const keepRatio = Math.round((Number(state.progress) || 0) * 10000) / 10000;
          if (keepRatio > 0) {
            state.positions[newPath] = keepRatio;
            saveStore('positions', state.positions);
          }
          let bmMoved = false;
          state.bookmarks.forEach((b) => {
            if (normPath(b.path) === '__clipboard__') {
              b.path = newPath;
              b.name = r.value.name || name;
              bmMoved = true;
            }
          });
          if (bmMoved) saveStore('bookmarks', state.bookmarks);
          clearDocCache();
          loadShelf({ async: true, forceRender: true });
          haptic('confirm');
          openFile(newPath, { force: true });
          toast(`已保存为 ${r.value.name || name} 并加入书架`);
        },
      },
    ];
    if (isDemoMode) {
      buttons.push({
        label: '下载 .md 文件到本地',
        onClick: (rawVal) => {
          let name = String(rawVal || defName).trim() || defName;
          if (!/\.(?:md|markdown|txt)$/i.test(name)) name += '.md';
          toast(downloadMarkdownFallback(name, content) ? `已开始下载 ${name}` : '浏览器不支持直接下载');
        },
      });
    }
    buttons.push({ label: '取消' });
    openCustomModal({
      title: '保存剪贴板内容为本地文档',
      desc,
      input: true,
      inputValue: defName,
      inputPlaceholder: '输入保存文件名（默认 .md）',
      buttons,
    });
  }

  $('clipSaveBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    promptSaveClipboardDoc();
  });
  $('clipBannerSaveBtn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    promptSaveClipboardDoc();
  });

  function openClipboardReader(prefillText = '') {
    let txt = prefillText;
    if (!txt && NB && typeof NB.readClipboard === 'function') {
      const r = callNative('readClipboard');
      if (r.ok && r.value) txt = r.value;
    }
    const launch = (content) => {
      const clean = String(content || '').trim();
      if (!clean) { toast('剪贴板里没有文字内容'); return; }
      const d = {
        path: '__clipboard__', name: '剪贴板直读', ext: '.md', size: clean.length,
        mtime: Date.now(), charCount: clean.length, content: clean, isClipboard: true, siblings: {},
      };
      state.doc = d;
      state.largeChIdx = 0;
      state.parsed = parseBlocks(d.content, '__clipboard__');
      state.curTocId = state.parsed.toc[0] ? state.parsed.toc[0].id : '';
      state.view = 'reader'; state.drawer = ''; state.hud = false;
      renderArticle();
      $('scrollEl').scrollTop = 0; state.progress = 0;
      syncChrome();
      toast('已进入剪贴板直读 · 点顶部「保存」可存为本地文档');
    };
    if (txt) { launch(txt); return; }
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
      navigator.clipboard.readText().then(launch).catch(() => toast('无法读取剪贴板'));
    } else toast('剪贴板为空');
  }

  // ─── 11. 目录长按文件夹弹层 (#dirActSheet) + 文件弹层改名/分享 ───
  function openDirActionSheet(dirPath, dirName) {
    state.actionDir = { path: normPath(dirPath), name: dirName };
    $('dirActTitle').textContent = dirName;
    $('dirActPath').textContent = state.actionDir.path.replace(/^\/storage\/emulated\/0/, '内部存储');
    openDrawer('dirAct');
  }
  $('dirActClose')?.addEventListener('click', () => { state.drawer = ''; syncChrome(); });
  $('dirActGrab')?.addEventListener('click', () => { state.drawer = ''; syncChrome(); });
  $('dirActShelfBtn')?.addEventListener('click', () => {
    const d = state.actionDir; if (!d) return;
    state.drawer = ''; syncChrome(); addImportedShelfDir(d.path, d.name);
  });
  $('dirActRootBtn')?.addEventListener('click', () => {
    const d = state.actionDir; if (!d) return;
    state.drawer = ''; syncChrome(); addImportedRootDir(d.path, d.name);
  });
  $('dirActFoldBtn')?.addEventListener('click', () => {
    const d = state.actionDir; if (!d) return;
    for (const k of Object.keys(state.expanded)) {
      if (k === d.path || k.startsWith(d.path + '/')) delete state.expanded[k];
    }
    saveStore('expanded', state.expanded);
    state.drawer = ''; syncChrome(); renderTreePane(); toast('已折叠该目录树');
  });
  $('dirActCopyBtn')?.addEventListener('click', () => {
    if (state.actionDir) { copyTextSafe(state.actionDir.path); toast('已复制目录路径'); }
    state.drawer = ''; syncChrome();
  });

  $('fileActRenameBtn')?.addEventListener('click', () => {
    const f = state.actionFile; if (!f) return;
    promptSafeRename(f.path, f.name);
  });
  $('fileActShareBtn')?.addEventListener('click', () => {
    const f = state.actionFile; if (!f) return;
    openCustomModal({
      title: f.name, desc: '原文件只读分享，绝不修改。',
      buttons: [
        { label: '系统分享（微信/QQ等）', primary: true, onClick: () => { state.drawer = ''; syncChrome(); callNative('shareFile', f.path); } },
        { label: '用其他应用打开', onClick: () => { state.drawer = ''; syncChrome(); callNative('openExternal', f.path); } },
        { label: '取消' },
      ],
    });
  });

  // ─── 12. 搜遍全书正文（异步事件流）+ 最近搜索历史胶囊 ───
  function recordSearchTerm(q) {
    const t = String(q || '').trim();
    if (!t || t.length < 1) return;
    state.searchHist = [t, ...(state.searchHist || []).filter((x) => x !== t)].slice(0, 8);
    saveStore('searchHist', state.searchHist);
    renderSearchHistoryBar();
  }

  function renderSearchHistoryBar() {
    const row = $('homeSearchHistRow');
    const clearBtn = $('homeSearchHistClear');
    if (!row) return;
    const show = state.homeSearchOpen && !state.homeSearchQuery.trim() && state.searchHist.length > 0;
    row.classList.toggle('hide', !show);
    if (clearBtn) clearBtn.style.display = show ? '' : 'none';
    if (!show) return;
    row.innerHTML = state.searchHist.map((t) =>
      `<span class="mo-shist-chip" data-shfill="${esc(t)}"><span>${esc(t)}</span><button type="button" class="mo-shist-del" data-shdel="${esc(t)}" aria-label="删除">×</button></span>`
    ).join('');
    row.querySelectorAll('[data-shfill]').forEach((el) => el.addEventListener('click', (e) => {
      if (e.target.closest('[data-shdel]')) return;
      const val = el.getAttribute('data-shfill');
      state.homeSearchQuery = val;
      $('homeSearchInput').value = val;
      triggerUnifiedSearch();
    }));
    row.querySelectorAll('[data-shdel]').forEach((btn) => btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = btn.getAttribute('data-shdel');
      state.searchHist = state.searchHist.filter((x) => x !== val);
      saveStore('searchHist', state.searchHist);
      renderSearchHistoryBar();
    }));
  }

  $('homeSearchHistClear')?.addEventListener('click', () => {
    state.searchHist = []; saveStore('searchHist', []); renderSearchHistoryBar();
  });

  function renderContentSearchPane() {
    const host = $('contentSearchHost');
    const stat = $('contentSearchStat');
    const q = state.homeSearchQuery.trim();
    $('homeSearchCnt').textContent = state.contentSearchHits.length ? `${state.contentSearchHits.length} 篇` : '';
    const stopBtn = $('contentSearchStop');
    if (stopBtn) stopBtn.style.display = state.contentSearchRunning ? '' : 'none';
    if (!q) {
      if (stat?.firstElementChild) stat.firstElementChild.textContent = '输入关键词，搜遍所有书架与目录里的正文内容';
      host.innerHTML = ''; return;
    }
    if (stat?.firstElementChild) {
      stat.firstElementChild.textContent = state.contentSearchRunning
        ? `正在搜索正文… 已扫描 ${state.contentSearchScanned} 篇，命中 ${state.contentSearchHits.length} 篇`
        : `正文搜索完成：已扫 ${state.contentSearchScanned} 篇，命中 ${state.contentSearchHits.length} 篇`;
    }
    if (!state.contentSearchHits.length && !state.contentSearchRunning) {
      host.innerHTML = '<div class="mo-empty"><div>未在任何文档正文中找到该关键词。</div></div>'; return;
    }
    host.innerHTML = state.contentSearchHits.map((it) => `
      <button type="button" class="mo-cs-card" data-cs-open="${esc(it.path)}" data-cs-q="${esc(q)}">
        <div class="mo-cs-top">
          <span class="mo-cs-title">${esc(it.title || it.name)}</span>
          <span class="mo-cs-meta">第 ${it.lineNo} 行 · ${it.hitCount} 处</span>
        </div>
        <div class="mo-cs-snip">${highlightMatch(it.snippet || '', q)}</div>
      </button>`).join('');
    host.querySelectorAll('[data-cs-open]').forEach((b) => b.addEventListener('click', () => {
      const p = b.getAttribute('data-cs-open'), sq = b.getAttribute('data-cs-q');
      if (sq) recordSearchTerm(sq);
      openFile(p, {
        onReady: () => {
          state.hud = false; state.searchOpen = true; $('searchInput').value = sq || '';
          syncChrome();
          $('searchInput').dispatchEvent(new Event('input'));
        },
      });
    }));
  }

  let csInputT = 0;
  function cancelFullTextSearch() {
    clearTimeout(csInputT);
    if (NB && typeof NB.cancelContentSearch === 'function' && state.contentSearchTaskId) {
      try { NB.cancelContentSearch(state.contentSearchTaskId); } catch {}
    }
    state.contentSearchTaskId = '';
    state.contentSearchRunning = false;
  }

  function startFullTextSearch(query, shouldRecord = false) {
    const q = String(query || '').trim();
    cancelFullTextSearch();
    state.contentSearchHits = [];
    state.contentSearchScanned = 0;
    if (!q) { renderContentSearchPane(); return; }
    if (shouldRecord) recordSearchTerm(q);
    const tid = `cs_${Date.now()}`;
    state.contentSearchTaskId = tid;
    state.contentSearchRunning = true;
    renderContentSearchPane();
    if (NB && typeof NB.startContentSearch === 'function') {
      callNative('startContentSearch', tid, q, false, JSON.stringify(state.roots), JSON.stringify(state.shelfCfg.shelfDirs || []));
    } else {
      // 浏览器测试模式回退：在当前内存文档里搜
      state.contentSearchRunning = false;
      state.contentSearchScanned = state.shelfBooks.length;
      renderContentSearchPane();
    }
  }

  function triggerUnifiedSearch() {
    renderHomeHeaderState();
    if (state.homeSearchMode === 'content') startFullTextSearch(state.homeSearchQuery, true);
    else runHomeSearch();
  }

  $('homeSearchModeSeg')?.querySelectorAll('[data-smode]').forEach((b) => b.addEventListener('click', () => {
    state.homeSearchMode = b.getAttribute('data-smode') || 'title';
    $('homeSearchModeSeg').querySelectorAll('[data-smode]').forEach((x) => x.classList.toggle('on', x === b));
    triggerUnifiedSearch();
  }));
  $('homeSearchInput')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && state.homeSearchQuery.trim()) {
      recordSearchTerm(state.homeSearchQuery);
      if (state.homeSearchMode === 'content') startFullTextSearch(state.homeSearchQuery, true);
    }
  });
  $('homeSearchInput')?.addEventListener('input', () => {
    if ($('homeSearchClear')) $('homeSearchClear').disabled = !state.homeSearchQuery.trim();
    renderSearchHistoryBar();
    if (state.homeSearchMode === 'content') {
      clearTimeout(csInputT);
      csInputT = setTimeout(() => startFullTextSearch(state.homeSearchQuery, false), 300);
    }
  });
  $('contentSearchStop')?.addEventListener('click', () => {
    cancelFullTextSearch();
    renderContentSearchPane();
  });

  // ─── 13. 本地图片全屏缩放灯箱 + 脚注浮窗 + 站内跨文档互链 ───
  let lbScale = 1, lbX = 0, lbY = 0, lbLastTap = 0;
  function applyLbTransform() {
    $('lbImg').style.transform = `translate3d(${lbX}px,${lbY}px,0) scale(${lbScale})`;
  }
  function openLightbox(src, cap) {
    lbScale = 1; lbX = 0; lbY = 0;
    $('lbImg').src = src;
    $('lbCap').textContent = cap || '';
    applyLbTransform();
    $('lightbox').classList.add('open');
    syncChrome();
  }
  function closeLightbox() { $('lightbox').classList.remove('open'); syncChrome(); }
  $('lbCloseBtn')?.addEventListener('click', closeLightbox);
  $('lbResetBtn')?.addEventListener('click', () => { lbScale = 1; lbX = 0; lbY = 0; applyLbTransform(); });
  (() => {
    const st = $('lbStage');
    if (!st) return;
    let mode = '', d0 = 0, s0 = 1, sx = 0, sy = 0, bx = 0, by = 0;
    st.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        mode = 'pinch';
        d0 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        s0 = lbScale;
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lbLastTap < 280) {
          lbScale = lbScale > 1.2 ? 1 : 2.2; lbX = 0; lbY = 0; applyLbTransform();
          lbLastTap = 0; mode = ''; return;
        }
        lbLastTap = now;
        if (lbScale > 1.05) { mode = 'pan'; sx = e.touches[0].clientX; sy = e.touches[0].clientY; bx = lbX; by = lbY; }
      }
    }, { passive: true });
    st.addEventListener('touchmove', (e) => {
      if (mode === 'pinch' && e.touches.length === 2 && d0 > 10) {
        e.preventDefault();
        const d1 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        lbScale = Math.max(0.8, Math.min(4.5, s0 * (d1 / d0)));
        applyLbTransform();
      } else if (mode === 'pan' && e.touches.length === 1) {
        e.preventDefault();
        lbX = bx + (e.touches[0].clientX - sx);
        lbY = by + (e.touches[0].clientY - sy);
        applyLbTransform();
      }
    }, { passive: false });
    st.addEventListener('touchend', () => { mode = ''; if (lbScale < 1) { lbScale = 1; lbX = 0; lbY = 0; applyLbTransform(); } }, { passive: true });
  })();

  function openFootnote(id, text) {
    hideSelBar();
    $('eyeCarePill')?.classList.remove('show');
    $('fnPopTitle').textContent = `注释 [${id}]`;
    $('fnPopBody').textContent = text || '无注释内容';
    $('fnPop').classList.add('show');
    haptic('tick');
  }
  $('fnPopClose')?.addEventListener('click', () => $('fnPop').classList.remove('show'));

  function handleWikiJump(fileRef, anchorRef) {
    if (!state.doc) return;
    if (!fileRef && anchorRef) {
      const hit = state.parsed.toc.find((t) => t.text.includes(anchorRef));
      if (hit) { recordJumpAnchor(); document.getElementById(hit.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      else toast(`未找到章节：${anchorRef}`);
      return;
    }
    const r = callNative('resolveDocLink', state.doc.path, fileRef);
    if (!r.ok || !r.value) { toast(r.error || `未找到文档：${fileRef}`); return; }
    const backPath = state.doc.path;
    const backName = getDisplayTitleForPath(backPath, state.doc.name);
    openFile(r.value.path, anchorRef ? {
      onReady: () => {
        const hit = state.parsed.toc.find((t) => t.text.includes(anchorRef));
        if (hit) document.getElementById(hit.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    } : {});
    toast(`已跳转 · 来自《${backName.slice(0, 10)}》`, { undoLabel: '返回原文档', ms: 5500, onUndo: () => openFile(backPath) });
  }

  // ─── 14. 全场景下拉刷新 (主页 + 阅读页) & 1:1 跟手下拉关闭弹层 & 列表左滑 & 双指字号 & 半透预览 ───
  function attachPullToRefresh(scrollEl, ptrEl, txtEl, onRefresh) {
    if (!scrollEl || !ptrEl) return;
    let sx = 0, sy = 0, pulling = false, ready = false, dist = 0;
    scrollEl.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1 && scrollEl.scrollTop <= 1 && !e.target.closest('.mo-filter-row,.mo-roots,.mo-shist-row,.mo-imp-shortcuts,.mo-imp-crumbs')) {
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; pulling = true; ready = false; dist = 0;
      } else pulling = false;
    }, { passive: true });
    scrollEl.addEventListener('touchmove', (e) => {
      if (!pulling || e.touches.length !== 1) return;
      if (scrollEl.scrollTop > 1) { pulling = false; ptrEl.style.height = '0px'; ptrEl.className = 'mo-ptr'; return; }
      const dy = e.touches[0].clientY - sy;
      const dx = Math.abs(e.touches[0].clientX - sx);
      if (dx > 12 && dx > Math.abs(dy)) {
        pulling = false; ready = false; ptrEl.className = 'mo-ptr'; ptrEl.style.height = '0px'; return;
      }
      if (dy <= 6) {
        if (dist > 0) { dist = 0; ready = false; ptrEl.classList.remove('pulling', 'ready'); ptrEl.style.height = '0px'; }
        return;
      }
      dist = Math.min(64, Math.round(dy * 0.42));
      ptrEl.classList.add('pulling');
      ptrEl.style.height = `${dist}px`;
      const nowReady = dist >= 46;
      if (nowReady !== ready) {
        ready = nowReady;
        ptrEl.classList.toggle('ready', ready);
        if (ready) haptic('tick');
      }
      txtEl.textContent = ready ? '松手立即刷新' : '下拉刷新';
    }, { passive: true });
    const endPull = (cancelled) => {
      if (!pulling) return;
      pulling = false;
      if (!cancelled && ready) {
        ptrEl.classList.remove('pulling', 'ready');
        ptrEl.classList.add('loading');
        ptrEl.style.height = '40px';
        txtEl.textContent = '正在刷新…';
        try { onRefresh(); } catch {}
        setTimeout(() => { ptrEl.classList.remove('loading'); ptrEl.style.height = '0px'; }, 360);
      } else {
        ptrEl.classList.remove('pulling', 'ready');
        ptrEl.style.height = '0px';
      }
    };
    scrollEl.addEventListener('touchend', () => endPull(false), { passive: true });
    scrollEl.addEventListener('touchcancel', () => endPull(true), { passive: true });
  }

  attachPullToRefresh($('homeBody'), $('homePtr'), $('homePtrTxt'), () => {
    const prevSet = new Set(state.shelfBooks.map((b) => normPath(b.path)));
    loadRoots();
    loadShelf({
      async: true,
      preserveScroll: true,
      prevSet,
      onDone: (_list, added) => {
        toast(added > 0 ? `已刷新 · 新增 ${added} 篇` : '已刷新 · 已是最新');
      },
    });
    if (state.homeTab === 'tree' || state.treeData) {
      if (state.activeRootPath && state.roots.some((r) => r.path === state.activeRootPath)) {
        loadTree(state.activeRootPath, false, false, { async: true });
      }
    }
    if (state.homeTab === 'history') renderHistoryPane();
  });

  attachPullToRefresh($('scrollEl'), $('readerPtr'), $('readerPtrTxt'), () => {
    if (state.doc && !state.doc.isClipboard) checkLive(true);
    else toast('已是最新内容');
  });

  // 文末继续上拉直进下一章/下篇（可开关；大文档优先进入下一卷/章绝不误跳其它 MD）
  (() => {
    const scroller = $('scrollEl');
    const bar = $('readerNextPull');
    const txt = $('readerNextPullTxt');
    if (!scroller || !bar || !txt) return;
    let sx = 0, sy = 0, pulling = false, ready = false, dist = 0, target = null, lockUntil = 0;

    const resolveTarget = () => {
      const d = state.doc;
      if (!d || state.view !== 'reader' || state.drawer || state.modalOpen || !state.prefs.pullNextChapter) return null;
      if (d.isLarge && Array.isArray(d.chapters) && state.largeChIdx < d.chapters.length - 1) {
        const nextIdx = state.largeChIdx + 1;
        const ch = d.chapters[nextIdx];
        return { kind: 'large', idx: nextIdx, verb: '下一章', name: (ch && ch.title) ? ch.title : `第 ${nextIdx + 1} 卷` };
      }
      if (d.siblings && d.siblings.next && d.siblings.next.path) {
        const sibTitle = getDisplayTitleForPath(d.siblings.next.path, d.siblings.next.name).replace(/\.(?:md|markdown|txt)$/i, '');
        return { kind: 'sib', path: d.siblings.next.path, verb: '下一篇', name: sibTitle || '下一篇文档' };
      }
      return null;
    };

    const atBottom = () => {
      const barH = bar.offsetHeight || 0;
      const baseScrollH = Math.max(0, scroller.scrollHeight - barH);
      return scroller.scrollTop + scroller.clientHeight >= baseScrollH - 6;
    };
    const resetBar = () => {
      pulling = false; ready = false; dist = 0; target = null;
      bar.classList.remove('pulling', 'ready');
      bar.style.height = '0px';
    };

    scroller.addEventListener('touchstart', (e) => {
      if (Date.now() < lockUntil || e.touches.length !== 1 || !atBottom()) { pulling = false; return; }
      const t = resolveTarget();
      if (!t) { pulling = false; return; }
      target = t;
      sx = e.touches[0].clientX; sy = e.touches[0].clientY;
      pulling = true; ready = false; dist = 0;
    }, { passive: true });

    scroller.addEventListener('touchmove', (e) => {
      if (!pulling || e.touches.length !== 1 || !target) return;
      if (!atBottom()) { resetBar(); return; }
      const dy = sy - e.touches[0].clientY; // 向上拖为正
      const dx = Math.abs(e.touches[0].clientX - sx);
      if (dx > 14 && dx > Math.abs(dy)) { resetBar(); return; }
      if (dy <= 8) {
        if (dist > 0) { dist = 0; ready = false; bar.classList.remove('pulling', 'ready'); bar.style.height = '0px'; }
        return;
      }
      dist = Math.min(72, Math.round(dy * 0.44));
      bar.classList.add('pulling');
      bar.style.height = `${dist}px`;
      scroller.scrollTop = scroller.scrollHeight;
      const nowReady = dist >= 50;
      if (nowReady !== ready) {
        ready = nowReady;
        bar.classList.toggle('ready', ready);
        if (ready) haptic('tick');
      }
      const shortName = String(target.name || '').slice(0, 16);
      txt.textContent = ready ? `松手进入${target.verb} · ${shortName}` : `继续上拉进入${target.verb} · ${shortName}`;
    }, { passive: true });

    const endPull = (cancelled) => {
      if (!pulling) return;
      const fire = (!cancelled && ready && target);
      const t = target;
      resetBar();
      if (fire && t) {
        lockUntil = Date.now() + 550;
        haptic('confirm');
        if (t.kind === 'large') loadLargeChapter(t.idx);
        else if (t.kind === 'sib') openFile(t.path);
      }
    };
    scroller.addEventListener('touchend', () => endPull(false), { passive: true });
    scroller.addEventListener('touchcancel', () => endPull(true), { passive: true });
  })();

  // 1:1 跟手下拉关闭所有底部弹层（通过 .dragging 瞬时关过渡，touchcancel 仅复原绝不误关）
  function attachFluidSheetSwipe(sheetEl) {
    if (!sheetEl) return;
    let sy = 0, sx = 0, dragging = false, dy = 0;
    sheetEl.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1 || !sheetEl.classList.contains('open')) return;
      if (e.target.closest('input, textarea, select')) { dragging = false; return; }
      const scroller = e.target.closest('.mo-sheet-scroll, .mo-code-editor');
      if (scroller && scroller.scrollTop > 1) { dragging = false; return; }
      sy = e.touches[0].clientY; sx = e.touches[0].clientX; dy = 0; dragging = true;
    }, { passive: true });
    sheetEl.addEventListener('touchmove', (e) => {
      if (!dragging || e.touches.length !== 1) return;
      const curDy = e.touches[0].clientY - sy;
      const curDx = Math.abs(e.touches[0].clientX - sx);
      if (curDy <= 6 || curDx > curDy) {
        if (dy > 0) { dy = 0; sheetEl.classList.remove('dragging'); sheetEl.style.transform = ''; }
        return;
      }
      const scroller = e.target.closest('.mo-sheet-scroll, .mo-code-editor');
      if (scroller && scroller.scrollTop > 1) { dragging = false; sheetEl.classList.remove('dragging'); sheetEl.style.transform = ''; return; }
      dy = curDy;
      sheetEl.classList.add('dragging');
      sheetEl.style.transform = `translate3d(0,${Math.round(dy * 0.85)}px,0)`;
    }, { passive: true });
    const resetDrag = () => {
      dragging = false;
      dy = 0;
      sheetEl.classList.remove('dragging');
      sheetEl.style.transform = '';
    };
    sheetEl.addEventListener('touchend', () => {
      if (!dragging) return;
      const moved = dy;
      resetDrag();
      if (moved > 84) {
        if (sheetEl.id === 'confirmSaveSheet') {
          state.modalOpen = false;
          syncChrome();
          return;
        }
        closeDrawer();
      }
    }, { passive: true });
    sheetEl.addEventListener('touchcancel', () => { if (dragging) resetDrag(); }, { passive: true });
  }
  document.querySelectorAll('.mo-sheet:not(.mo-page)').forEach(attachFluidSheetSwipe);

  // 全屏二级页面：Android 端完全交由原生 OnBackInvokedCallback 统一处理（根治与系统边缘手势及返回钮冲突造成的从左向右跳动）；仅纯桌面 Web 回退启用带死区保护的边缘手势
  if (!NB) {
    document.querySelectorAll('.mo-page').forEach((pageEl) => {
      let sx = 0, sy = 0, tracking = false, dx = 0;
      pageEl.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || !pageEl.classList.contains('open')) return;
        if (e.target.closest('.mo-page-hd, button, input, textarea, a')) return;
        if (pageEl.id === 'settingsSheet' && (state.settingsSub || state.settingsQuery)) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
        tracking = sx <= 22; dx = 0;
      }, { passive: true });
      pageEl.addEventListener('touchmove', (e) => {
        if (!tracking || e.touches.length !== 1) return;
        const curDx = e.touches[0].clientX - sx, curDy = e.touches[0].clientY - sy;
        if (curDx < 0 || Math.abs(curDy) > Math.abs(curDx) * 1.1) {
          tracking = false; dx = 0; pageEl.classList.remove('dragging'); pageEl.style.transform = '';
          return;
        }
        if (curDx <= 14) return;
        dx = curDx;
        pageEl.classList.add('dragging');
        pageEl.style.transform = `translate3d(${Math.round((dx - 14) * 0.9)}px,0,0)`;
      }, { passive: true });
      const resetSwipe = () => {
        tracking = false; dx = 0;
        pageEl.classList.remove('dragging');
        pageEl.style.transform = '';
      };
      pageEl.addEventListener('touchend', () => {
        if (!tracking) return;
        const moved = dx;
        resetSwipe();
        if (moved > 86) {
          if (state.drawer === 'source' && tryCloseSourceSheet()) return;
          closeDrawer();
        }
      }, { passive: true });
      pageEl.addEventListener('touchcancel', () => { if (tracking) resetSwipe(); }, { passive: true });
    });
  }

  // TOC 抽屉右滑关闭（若列表项正在左滑操作则不误关抽屉）
  (() => {
    const el = $('tocDrawer');
    if (!el) return;
    let sx = 0, sy = 0, hadSwipe = false;
    el.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; hadSwipe = Boolean(openSwipeEl); }
    }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (hadSwipe || openSwipeEl) return;
      const t = e.changedTouches?.[0]; if (!t) return;
      if (t.clientX - sx > 64 && Math.abs(t.clientX - sx) > Math.abs(t.clientY - sy) * 1.4) { state.drawer = ''; syncChrome(); }
    }, { passive: true });
  })();

  // 列表左滑快捷操作（同一时间仅展开 1 行；仅在滑出时显现 .swiping 操作钮，根治毛玻璃透红底）
  let openSwipeEl = null;
  function closeOpenSwipe() {
    if (openSwipeEl) {
      openSwipeEl.style.transform = '';
      openSwipeEl.closest('.mo-swipe-item')?.classList.remove('swiping');
      openSwipeEl = null;
    }
  }
  function bindSwipeList(container) {
    if (!container) return;
    if (openSwipeEl && !document.body.contains(openSwipeEl)) openSwipeEl = null;
    container.querySelectorAll('.mo-swipe-item').forEach((item) => {
      const fg = item.querySelector('.mo-swipe-fg');
      const acts = item.querySelector('.mo-swipe-acts');
      if (!fg || !acts) return;
      let sx = 0, sy = 0, locked = '', base = 0;
      fg.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        if (openSwipeEl && openSwipeEl !== fg) closeOpenSwipe();
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; locked = '';
        base = openSwipeEl === fg ? -(acts.offsetWidth || 108) : 0;
      }, { passive: true });
      fg.addEventListener('touchmove', (e) => {
        if (e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - sx, dy = e.touches[0].clientY - sy;
        if (!locked) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { locked = 'v'; closeOpenSwipe(); return; }
          if (Math.abs(dx) > 10) locked = 'h';
        }
        if (locked !== 'h') return;
        const maxW = acts.offsetWidth || 108;
        const tx = Math.max(-maxW, Math.min(0, base + dx));
        item.classList.toggle('swiping', tx < -2);
        fg.style.transitionDuration = '0ms';
        fg.style.transform = `translate3d(${tx}px,0,0)`;
      }, { passive: true });
      const settle = (tx) => {
        const maxW = acts.offsetWidth || 108;
        fg.style.transitionDuration = '';
        if (tx < -maxW * 0.42) {
          item.classList.add('swiping');
          fg.style.transform = `translate3d(${-maxW}px,0,0)`;
          openSwipeEl = fg;
        } else {
          fg.style.transform = '';
          item.classList.remove('swiping');
          if (openSwipeEl === fg) openSwipeEl = null;
        }
      };
      fg.addEventListener('touchend', (e) => {
        if (locked !== 'h') return;
        const t = e.changedTouches?.[0];
        settle(base + ((t ? t.clientX : sx) - sx));
      }, { passive: true });
      fg.addEventListener('touchcancel', () => {
        if (locked !== 'h') return;
        settle(0);
      }, { passive: true });
    });
  }

  // 双指捏合调字号（默认关闭，仅当 state.prefs.pinchFontSize === true 时生效）
  (() => {
    const sc = $('scrollEl');
    let pinchD0 = 0, pinchFs0 = 19, hideT = 0;
    sc.addEventListener('touchstart', (e) => {
      if (!state.prefs.pinchFontSize || state.view !== 'reader' || state.drawer) return;
      if (e.touches.length === 2) {
        pinchD0 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        pinchFs0 = state.prefs.fontSize;
      }
    }, { passive: true });
    sc.addEventListener('touchmove', (e) => {
      if (!pinchD0 || !state.prefs.pinchFontSize || e.touches.length !== 2) return;
      const d1 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const step = Math.round((d1 - pinchD0) / 18);
      const nextFs = Math.max(13, Math.min(28, pinchFs0 + step));
      if (nextFs !== state.prefs.fontSize) {
        state.prefs.fontSize = nextFs;
        applyTheme();
        haptic('tick');
        $('briPill').textContent = `字号 ${nextFs}px`;
        $('briPill').classList.add('show');
        clearTimeout(hideT);
      }
    }, { passive: true });
    sc.addEventListener('touchend', () => {
      if (!pinchD0) return;
      pinchD0 = 0;
      saveStore('prefs', state.prefs);
      clearTimeout(hideT);
      hideT = setTimeout(() => $('briPill').classList.remove('show'), 700);
    }, { passive: true });
  })();

  // 排版调节半透实时预览（默认关闭，开启后点按看书快捷板自动半透显露正文）
  let peekTimer = 0;
  function triggerTypePeek() {
    if (!state.prefs.peekTypography || state.view !== 'reader' || state.drawer !== 'quickRead') return;
    $('quickReadSheet')?.classList.add('peeking');
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => $('quickReadSheet')?.classList.remove('peeking'), 1100);
  }
  ['qrFsDown', 'qrFsUp', 'qrLhDown', 'qrLhUp'].forEach((id) => {
    $(id)?.addEventListener('click', triggerTypePeek);
  });
  $('qrBriRange')?.addEventListener('input', triggerTypePeek);

  // ─── 15. 绑定全部 v3 新增设置开关、顶栏快捷按钮、大文档分卷按钮与工具入口 ───
  $('pinchFsSw')?.addEventListener('click', () => { state.prefs.pinchFontSize = !state.prefs.pinchFontSize; savePrefs(); toast(state.prefs.pinchFontSize ? '已开启双指捏合调字号' : '已关闭双指调字号'); });
  $('peekTypeSw')?.addEventListener('click', () => { state.prefs.peekTypography = !state.prefs.peekTypography; savePrefs(); toast(state.prefs.peekTypography ? '已开启排版半透预览' : '已关闭排版半透预览'); });
  $('mdPolicySeg')?.querySelectorAll('[data-mdp]').forEach((b) => b.addEventListener('click', () => {
    state.prefs.mdPolicy = b.getAttribute('data-mdp') || 'standard'; savePrefs(); rerenderKeepScroll();
  }));
  $('dialBarSw')?.addEventListener('click', () => { state.prefs.dialogueBar = !state.prefs.dialogueBar; savePrefs(); rerenderKeepScroll(); });
  $('whRemainSw')?.addEventListener('click', () => { state.prefs.whShowRemain = !state.prefs.whShowRemain; savePrefs(); updateMeta(); });
  $('whChapSw')?.addEventListener('click', () => { state.prefs.whShowChap = !state.prefs.whShowChap; savePrefs(); updateMeta(); });
  $('whClockSw')?.addEventListener('click', () => { state.prefs.whShowClock = !state.prefs.whShowClock; savePrefs(); if (state.prefs.whShowClock) refreshBattery(); updateMeta(); });
  $('hudDayNightSw')?.addEventListener('click', () => { state.prefs.hudDayNight = !state.prefs.hudDayNight; savePrefs(); });
  $('touchLockSw')?.addEventListener('click', () => {
    state.prefs.touchLock = !state.prefs.touchLock; savePrefs(); syncChrome();
    toast(state.prefs.touchLock ? '已开启防误触锁（屏蔽左右翻页）' : '已关闭防误触锁');
  });
  $('lockDot')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.prefs.touchLock = false; savePrefs(); syncChrome(); haptic('confirm'); toast('已解除防误触锁');
  });
  $('portraitLockSw')?.addEventListener('click', () => { state.prefs.portraitLock = !state.prefs.portraitLock; savePrefs(); toast(state.prefs.portraitLock ? '已强制锁定竖屏' : '已恢复自动方向'); });
  $('liveWatchSw')?.addEventListener('click', () => {
    state.prefs.liveWatch = !state.prefs.liveWatch; savePrefs();
    if (!state.prefs.liveWatch && NB && typeof NB.unwatchFile === 'function') NB.unwatchFile();
    else if (state.prefs.liveWatch && state.view === 'reader' && state.doc && !state.doc.isClipboard && NB && typeof NB.watchFile === 'function') NB.watchFile(state.doc.path);
  });
  $('hapticSw')?.addEventListener('click', () => { state.prefs.haptics = !state.prefs.haptics; savePrefs(); if (state.prefs.haptics) haptic('tick'); });
  $('eyeCareSeg')?.querySelectorAll('[data-ec]').forEach((b) => b.addEventListener('click', () => {
    state.prefs.eyeCareMin = Number(b.getAttribute('data-ec') || 0);
    state.eyeCareNextAt = state.prefs.eyeCareMin > 0 ? (state.sessionReadSec + state.prefs.eyeCareMin * 60) : 0;
    savePrefs();
  }));

  // 顶栏一键日夜热切（保持当前独立大风格不变，仅在其专属日间/夜间配色之间无缝切换并记忆）
  $('dayNightBtn')?.addEventListener('click', () => {
    const p = getCurrentPreset();
    const curStyle = getActiveStyleObj ? getActiveStyleObj().id : (state.prefs.uiStyle || 'minimal');
    state.prefs.preset = resolveStylePreset(curStyle, !p.dark);
    savePrefs();
    triggerEinkRefresh?.();
    toast(`已切换至「${getCurrentPreset().name}」`);
  });

  // 全应用统一微触觉反馈（所有开关、分段、步进、风格卡、配色卡、字体卡、导航、工具钮按下即带细腻物理震感）
  let lastTapHapticAt = 0;
  $('app')?.addEventListener('click', (e) => {
    const ctl = e.target.closest('.mo-switch,.mo-segbtn,.mo-step-btn,.mo-pcard,.mo-style-card,.mo-font-card,.mo-chip,.mo-btn:not(:disabled),.mo-dock-btn,.mo-cat-row,.mo-nav-tab,.mo-qr-pill,.mo-qr-more,.mo-page-back,.mo-page-hd-act,.mo-nav-row,.mo-ab-sw,.mo-ab-polar,.mo-hud-pill');
    if (!ctl) return;
    const now = Date.now();
    if (now - lastTapHapticAt < 45) return;
    lastTapHapticAt = now;
    haptic('tick');
  });

  // 自动阅读睡前定时
  const SLEEP_CYCLE = [0, 15, 30, 45, 60];
  $('autoSleepBtn')?.addEventListener('click', () => {
    const idx = SLEEP_CYCLE.indexOf(state.auto.sleepMin || 0);
    const next = SLEEP_CYCLE[(idx + 1) % SLEEP_CYCLE.length];
    state.auto.sleepMin = next;
    state.auto.sleepEndMs = next > 0 ? (Date.now() + next * 60000) : 0;
    state.auto.sleepExpired = false;
    syncChrome(); haptic('tick');
    toast(next > 0 ? `自动阅读将于 ${next} 分钟后暂停` : '已取消自动阅读定时');
  });

  // 超大文档上一卷 / 下一卷
  $('largePrevBtn')?.addEventListener('click', () => loadLargeChapter(state.largeChIdx - 1));
  $('largeNextBtn')?.addEventListener('click', () => loadLargeChapter(state.largeChIdx + 1));

  // 设置 -> 工具 Tab 快捷入口（带上级返回栈，点 ← 平滑回设置）
  $('toolPurifyBtn')?.addEventListener('click', () => { state.purifyTab = 'view'; openDrawer('purify', 'settings'); });
  $('toolSourceBtn')?.addEventListener('click', () => openSourceSheet('code', 'settings'));
  $('toolClipBtn')?.addEventListener('click', () => { state.drawerParent = ''; state.drawer = ''; syncChrome(); openClipboardReader(); });
  $('toolColBtn')?.addEventListener('click', () => openDrawer('collection', 'settings'));
  $('toolStatsBtn')?.addEventListener('click', () => openDrawer('stats', 'settings'));
  $('toolBackupBtn')?.addEventListener('click', () => openDrawer('backup', 'settings'));

  // ─── 16. 原生异步事件总线（FileObserver 热更新 / Intent 打开 / 全文检索流 / 窗口焦点） ───
  window.__moyueEvent = (type, payload) => {
    const p = payload || {};
    if (type === 'file:changed') {
      if (state.prefs.liveWatch && state.view === 'reader' && state.doc && normPath(p.path) === normPath(state.doc.path)) {
        if (p.mtime !== state.doc.mtime || p.size !== state.doc.size) {
          openFile(state.doc.path, { keepScroll: true, silent: true, force: true });
        }
      }
      return;
    }
    if (type === 'file:deleted') {
      if (state.view === 'reader' && state.doc && normPath(p.path) === normPath(state.doc.path)) {
        toast('当前文件在外部被移动或删除');
      }
      return;
    }
    if (type === 'intent:open') {
      if (p.path) {
        loadShelf({ async: true, preserveScroll: true });
        openFile(p.path, { force: true });
        toast('已用墨阅打开外部文档');
      } else if (p.text) {
        openClipboardReader(p.text);
      }
      return;
    }
    if (type === 'search:chunk') {
      if (p.taskId !== state.contentSearchTaskId) return;
      state.contentSearchScanned = Number(p.scanned || state.contentSearchScanned);
      if (Array.isArray(p.items)) state.contentSearchHits.push(...p.items);
      renderContentSearchPane();
      return;
    }
    if (type === 'search:done') {
      if (p.taskId !== state.contentSearchTaskId) return;
      state.contentSearchRunning = false;
      state.contentSearchScanned = Number(p.scanned || state.contentSearchScanned);
      renderContentSearchPane();
      return;
    }
    if (type === 'doc:loaded') {
      handleDocLoaded?.(p);
      return;
    }
    if (type === 'shelf:loaded') {
      app.handleShelfLoaded?.(p);
      return;
    }
    if (type === 'tree:loaded') {
      app.handleTreeLoaded?.(p);
      return;
    }
    if (type === 'browse:result') {
      if (p.reqId && p.reqId !== state.importReqId) return;
      state.importLoading = false;
      state.importProbing = (p.phase === 'fast');
      if (p.error) {
        toast(p.error);
        renderImportSheetV3();
        return;
      }
      if (p.data) {
        state.importBrowse = p.data;
        const cp = normPath(p.data.path || '');
        if (cp && p.phase !== 'fast') {
          state.importCache = state.importCache || {};
          state.importCache[cp] = { ts: Date.now(), data: p.data };
        }
        renderImportSheetV3();
      }
      return;
    }
    if (type === 'app:focus') {
      state.appFocused = Boolean(p.focused);
      if (state.appFocused) state.lastActiveMs = Date.now();
    }
  };

  function checkPendingIntent() {
    if (!NB || typeof NB.consumePendingIntent !== 'function') return;
    const r = callNative('consumePendingIntent');
    if (r.ok && r.value) {
      if (r.value.path) openFile(r.value.path, { force: true });
      else if (r.value.text) openClipboardReader(r.value.text);
    }
  }

  // 注册全部 v3 方法到共享上下文，并启动 boot()
  Object.assign(app, {
    loadExternalResources, refreshBattery, checkPendingIntent, sanitizeFontFamilyId,
    renderImportSheetV3, renderPurifySheet, promptExemptRule,
    openSourceSheet, tryCloseSourceSheet, triggerWriteFrontmatter,
    renderBackupSheet, renderStatsSheet, renderAboutSheet, openExternalUrlSafe, renderCollectionSheet,
    openNoteEditor, openNoteForSelection, openClipboardReader, promptSaveClipboardDoc, openDirActionSheet,
    renderSearchHistoryBar, renderContentSearchPane, cancelFullTextSearch,
    openLightbox, closeLightbox, openFootnote, handleWikiJump,
    bindSwipeList,
  });

  if (typeof window.__moyueBoot === 'function') window.__moyueBoot();
})();
