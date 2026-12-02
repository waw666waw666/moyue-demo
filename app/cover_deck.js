/* ═══════════════════════════════════════════════════════════════════════════
 * 墨阅 · 400 张内置精修书封映射层（0 封面生成算法 · 纯静态 WebP 查表）
 * 8 套大风格 × 50 张本地独立精绘高定图版 = 400 张离线书封
 * ═══════════════════════════════════════════════════════════════════════════ */
(() => {
  'use strict';

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hashStr(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function cleanTitleParts(rawTitle, eyebrow, subtitle) {
    let main = String(rawTitle || '未命名文档').trim()
      .replace(/\.(?:md|markdown|txt|epub|pdf)$/i, '')
      .replace(/(?:[\[【(（]\s*(?:精校|校对|完结|全本|未删节|高清|文字版|电子版|txt|md)\s*[\]】)）])/gi, '')
      .trim();
    let eb = String(eyebrow || '').trim();
    let sub = String(subtitle || '').trim();
    const m = /^(.+?)\s*(?:[：:—–]|(?:\s-\s)|·)\s*(.+)$/.exec(main);
    if (m && m[1].trim().length >= 2 && m[2].trim().length >= 2) {
      const a = m[1].trim(), b = m[2].trim();
      if (a.length <= 6 && b.length >= a.length) {
        if (!eb) eb = a;
        main = b;
      } else {
        main = a;
        if (!sub) sub = b;
      }
    }
    return { main: main || '未命名文档', eyebrow: eb, subtitle: sub };
  }

  function getDeck(styleId) {
    const all = window.MOYUE_COVERS || {};
    return all[styleId] || all.minimal || [];
  }

  const shelfResolved = new Map();

  function getCandidatePool(styleId, isDark) {
    const deck = getDeck(styleId);
    const all = [];
    for (let i = 0; i < deck.length; i++) all.push(i);
    if (styleId === 'eink_retro') {
      const matched = all.filter((i) => Boolean(deck[i].d) === Boolean(isDark));
      if (matched.length) return matched;
    }
    return all;
  }

  function prepareShelfDeck(styleId, bookKeys, isDark, customIdxMap) {
    const deck = getDeck(styleId);
    const pool = getCandidatePool(styleId, isDark);
    if (!pool.length) return;
    const prefix = `${styleId}|${isDark ? 1 : 0}|`;
    const used = new Set();
    const assignedShape = [];
    const assignedLayout = [];
    const n = pool.length;
    const stride = (n % 7 === 0 || n % 11 === 0) ? 13 : 7;

    // 先记录用户显式固定过的封面，避免相邻自动分配撞图
    if (customIdxMap) {
      for (let k = 0; k < bookKeys.length; k++) {
        const ci = customIdxMap[bookKeys[k]];
        if (typeof ci === 'number' && Number.isFinite(ci) && ci >= 0) {
          used.add(Math.floor(ci) % deck.length);
        }
      }
    }

    const getShape = (i) => (deck[i] && (deck[i].s || deck[i].l)) || String(i);
    const getLay = (i) => (deck[i] && deck[i].l) || 'bottom';

    for (let pos = 0; pos < bookKeys.length; pos++) {
      const bk = bookKeys[pos] || '';
      const ci = customIdxMap ? customIdxMap[bk] : -1;
      if (typeof ci === 'number' && Number.isFinite(ci) && ci >= 0) {
        const fixed = Math.floor(ci) % deck.length;
        shelfResolved.set(prefix + bk, fixed);
        assignedShape.push(getShape(fixed));
        assignedLayout.push(getLay(fixed));
        continue;
      }
      if (used.size >= n) used.clear();
      const start = hashStr(`${styleId}|${bk}`) % n;
      const prev1S = pos >= 1 ? assignedShape[pos - 1] : '';
      const prev2S = pos >= 2 ? assignedShape[pos - 2] : '';
      const prev1L = pos >= 1 ? assignedLayout[pos - 1] : '';
      let chosen = -1;

      // 优先：不重复图版 + 与左邻/上邻异形异题材 + 避开左邻同排版区
      for (let step = 0; step < n; step++) {
        const idx = pool[(start + step * stride) % n];
        const s = getShape(idx), l = getLay(idx);
        if (!used.has(idx) && s !== prev1S && s !== prev2S && l !== prev1L) { chosen = idx; break; }
      }
      // 次选：不重复图版 + 与左邻/上邻异形异题材
      if (chosen < 0) {
        for (let step = 0; step < n; step++) {
          const idx = pool[(start + step * stride) % n];
          const s = getShape(idx);
          if (!used.has(idx) && s !== prev1S && s !== prev2S) { chosen = idx; break; }
        }
      }
      // 三选：不重复图版 + 避开左邻同形
      if (chosen < 0) {
        for (let step = 0; step < n; step++) {
          const idx = pool[(start + step * stride) % n];
          if (!used.has(idx) && getShape(idx) !== prev1S) { chosen = idx; break; }
        }
      }
      // 兜底：任意未用图版
      if (chosen < 0) {
        for (let step = 0; step < n; step++) {
          const idx = pool[(start + step * stride) % n];
          if (!used.has(idx)) { chosen = idx; break; }
        }
      }
      if (chosen < 0) chosen = pool[start];
      used.add(chosen);
      assignedShape.push(getShape(chosen));
      assignedLayout.push(getLay(chosen));
      shelfResolved.set(prefix + bk, chosen);
    }
  }

  function resolvePlateIndex(styleId, bookKey, customIdx, isDark) {
    const deck = getDeck(styleId);
    if (!deck.length) return 0;
    if (typeof customIdx === 'number' && Number.isFinite(customIdx) && customIdx >= 0) {
      return Math.floor(customIdx) % deck.length;
    }
    const cacheKey = `${styleId}|${isDark ? 1 : 0}|${bookKey || ''}`;
    if (shelfResolved.has(cacheKey)) return shelfResolved.get(cacheKey);
    const pool = getCandidatePool(styleId, isDark);
    const h = hashStr(`${styleId}|${bookKey || ''}`);
    return pool[h % pool.length];
  }

  function getPlate(styleId, bookKey, customIdx, isDark) {
    const deck = getDeck(styleId);
    if (!deck.length) return null;
    const idx = resolvePlateIndex(styleId, bookKey, customIdx, isDark);
    return Object.assign({ idx, total: deck.length }, deck[idx]);
  }

  function isLightHex(hex) {
    const s = String(hex || '').trim();
    let r = 0, g = 0, b = 0;
    if (/^#[0-9a-fA-F]{6}$/.test(s)) {
      r = parseInt(s.slice(1, 3), 16);
      g = parseInt(s.slice(3, 5), 16);
      b = parseInt(s.slice(5, 7), 16);
    } else if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      r = parseInt(s[1] + s[1], 16);
      g = parseInt(s[2] + s[2], 16);
      b = parseInt(s[3] + s[3], 16);
    } else {
      return false;
    }
    const f = (c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return (0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)) > 0.36;
  }

  function renderDeckCoverHtml(opts) {
    const {
      styleId = 'minimal',
      bookKey = '',
      customIdx = -1,
      isDark = false,
      title = '',
      eyebrow = '',
      subtitle = '',
      pctInt = 0,
      eager = false,
      highlightFn = null,
      searchQuery = '',
    } = opts || {};

    const plate = getPlate(styleId, bookKey, customIdx, isDark);
    if (!plate) return '';
    const parts = cleanTitleParts(title, eyebrow, subtitle);
    const titleHtml = (highlightFn && searchQuery) ? highlightFn(parts.main, searchQuery) : escHtml(parts.main);
    const vMain = parts.main.slice(0, 11);
    const vTitleHtml = (highlightFn && searchQuery) ? highlightFn(vMain, searchQuery) : escHtml(vMain);
    const lay = plate.l || 'bottom';
    const isVert = lay === 'vertical' || lay === 'vertical_left' || lay === 'vertical_right';
    const isStamp = styleId === 'stamp_journal' || lay.startsWith('stamp_');
    const titleLen = parts.main.length;
    const sizeCls = isVert
      ? (titleLen > 8 ? ' sz-xs' : (titleLen > 5 ? ' sz-sm' : ''))
      : (titleLen > 12 ? ' sz-xs' : (titleLen > 7 ? ' sz-sm' : ''));
    const lightCls = plate.d ? ' is-dark-plate' : ' is-light-plate';
    const showProg = pctInt > 0 && !isStamp;
    const vertCls = lay === 'vertical_right' ? 'lay-vertical_right' : 'lay-vertical';
    const sealTextCol = isLightHex(plate.a) ? '#161616' : '#fbf8f2';

    const typoHtml = isVert
      ? `<div class="mo-deck-typo ${vertCls}${sizeCls}" style="color:${plate.i}">
           <div class="mo-deck-vtitle">${vTitleHtml}</div>
           <span class="mo-deck-vseal" style="background:${plate.a};color:${sealTextCol}">${escHtml((parts.main.replace(/[^\u4e00-\u9fff]/g, '')[0]) || '藏')}</span>
         </div>`
      : `<div class="mo-deck-typo lay-${escHtml(lay)}${sizeCls}" style="--dk-ink:${plate.i};--dk-muted:${plate.m};--dk-acc:${plate.a}">
           ${parts.eyebrow ? `<div class="mo-deck-eb">${escHtml(parts.eyebrow.slice(0, 16))}</div>` : ''}
           <div class="mo-deck-title">${titleHtml}</div>
           ${parts.subtitle ? `<div class="mo-deck-sub">${escHtml(parts.subtitle.slice(0, 20))}</div>` : ''}
         </div>`;

    const progHtml = !isStamp
      ? `<div class="mo-deck-prog"${showProg ? '' : ' style="display:none"'}><div class="mo-deck-prog-fill" style="width:${Math.min(100, Math.max(0, pctInt))}%;background:${plate.a}"></div></div>`
      : '';

    return `<div class="mo-deck-wrap${lightCls}" data-deck-idx="${plate.idx}" data-deck-shape="${escHtml(plate.s || lay)}">
      <img class="mo-deck-img" loading="${eager ? 'eager' : 'lazy'}" decoding="async" src="${escHtml(plate.f)}" alt="" />
      ${typoHtml}
      ${progHtml}
    </div>`;
  }

  window.MoYueCoverDeck = {
    getDeck,
    prepareShelfDeck,
    resolvePlateIndex,
    getPlate,
    renderDeckCoverHtml,
  };
})();
