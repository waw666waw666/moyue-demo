/* ═══ 墨阅 v3.0 核心纯逻辑引擎（YAML v3 / 5阶段非破坏净化与AI隔离 / 多声部智能分色 / 4层CSS沙箱） ═══ */
(function () {
  'use strict';

  const stripInvisLead = (s) => String(s || '').replace(/^[\uFEFF\u200B\u200C\u200D]+/, '');

  // ─── 1. 安全颜色解析与 WCAG 对比度护眼自校正 ───
  const SAFE_COL_RE = /^(?:#[0-9a-fA-F]{3,8}|(?:rgb|rgba|hsl|hsla|oklch)\([0-9.,%\s/+-]+\)|[a-zA-Z]{3,20})$/;
  function safeColor(v) {
    const s = String(v || '').trim();
    return s && SAFE_COL_RE.test(s) ? s : '';
  }

  function safeBgOrGrad(v) {
    const s = String(v || '').trim();
    if (!s || /url\(|expression|javascript|import/i.test(s)) return '';
    if (SAFE_COL_RE.test(s)) return s;
    if (/^(?:linear|radial)-gradient\([0-9a-zA-Z#%,.\s()-]{6,220}\)$/.test(s)) return s;
    return '';
  }

  function parseHexRgb(hex) {
    const s = String(hex || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(s)) {
      return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
    }
    if (/^#[0-9a-fA-F]{3}$/.test(s)) {
      return [parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16), parseInt(s[3] + s[3], 16)];
    }
    const m = s.match(/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
    return null;
  }

  function relLum(rgb) {
    const f = (c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  }

  function contrastRatio(rgb1, rgb2) {
    const l1 = relLum(rgb1), l2 = relLum(rgb2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  function ensureReadableColor(fg, bgHex, minRatio = 4.5) {
    const fgRgb = parseHexRgb(fg);
    const bgRgb = parseHexRgb(bgHex);
    if (!fgRgb || !bgRgb) return fg;
    if (contrastRatio(fgRgb, bgRgb) >= minRatio) return fg;
    const bgDark = relLum(bgRgb) < 0.35;
    let [r, g, b] = fgRgb;
    for (let step = 0; step < 16; step++) {
      if (bgDark) {
        r = Math.min(255, Math.round(r + (255 - r) * 0.22));
        g = Math.min(255, Math.round(g + (255 - g) * 0.22));
        b = Math.min(255, Math.round(b + (255 - b) * 0.22));
      } else {
        r = Math.max(0, Math.round(r * 0.78));
        g = Math.max(0, Math.round(g * 0.78));
        b = Math.max(0, Math.round(b * 0.78));
      }
      if (contrastRatio([r, g, b], bgRgb) >= minRatio) return `rgb(${r},${g},${b})`;
    }
    // 末轮强保底：若极端色跑满 16 步仍未达 minRatio，朝极值收敛确保正文可读
    const [tr, tg, tb] = bgDark ? [246, 246, 248] : [20, 20, 24];
    for (let k = 1; k <= 8; k++) {
      const t = k / 8;
      const cr = Math.round(r + (tr - r) * t);
      const cg = Math.round(g + (tg - g) * t);
      const cb = Math.round(b + (tb - b) * t);
      if (contrastRatio([cr, cg, cb], bgRgb) >= minRatio) return `rgb(${cr},${cg},${cb})`;
    }
    return `rgb(${tr},${tg},${tb})`;
  }

  // ─── 2. 轻量安全 YAML Frontmatter v3 解析器（上限 200 行，支持 3 层嵌套与数组，100% 兼容 v2.2） ───
  function parseYamlScalar(raw) {
    let s = String(raw || '').trim();
    if (!s) return '';
    if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
      return s.slice(1, -1).replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    }
    // 去掉行尾非引号内注释
    const cIdx = s.indexOf(' #');
    if (cIdx > 0) s = s.slice(0, cIdx).trim();
    if (s === 'true') return true;
    if (s === 'false') return false;
    if (s === 'null' || s === '~') return null;
    if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
    if (s.startsWith('[') && s.endsWith(']')) {
      const inner = s.slice(1, -1).trim();
      if (!inner) return [];
      const items = [];
      let cur = '', quote = '';
      for (let i = 0; i < inner.length; i++) {
        const ch = inner[i];
        if (quote) {
          if (ch === '\\' && i + 1 < inner.length) { cur += ch + inner[++i]; continue; }
          if (ch === quote) quote = '';
          cur += ch;
        } else if (ch === '"' || ch === "'") {
          quote = ch; cur += ch;
        } else if (ch === ',') {
          items.push(parseYamlScalar(cur)); cur = '';
        } else cur += ch;
      }
      if (cur.trim()) items.push(parseYamlScalar(cur));
      return items;
    }
    if (s.startsWith('{') && s.endsWith('}')) {
      const inner = s.slice(1, -1).trim();
      const obj = {};
      if (!inner) return obj;
      const parts = [];
      let cur = '', quote = '';
      for (let i = 0; i < inner.length; i++) {
        const ch = inner[i];
        if (quote) {
          if (ch === '\\' && i + 1 < inner.length) { cur += ch + inner[++i]; continue; }
          if (ch === quote) quote = '';
          cur += ch;
        } else if (ch === '"' || ch === "'") { quote = ch; cur += ch; }
        else if (ch === ',') { parts.push(cur); cur = ''; }
        else cur += ch;
      }
      if (cur.trim()) parts.push(cur);
      for (const p of parts) {
        const ci = p.indexOf(':');
        if (ci <= 0) continue;
        obj[p.slice(0, ci).trim()] = parseYamlScalar(p.slice(ci + 1));
      }
      return obj;
    }
    return s;
  }

  function parseFrontmatterV3(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    const lines = text.split('\n');
    if (lines.length < 3 || stripInvisLead(lines[0]).trim() !== '---') {
      return { fm: {}, body: text, fmLines: 0 };
    }
    let endIdx = -1;
    const maxScan = Math.min(lines.length, 205);
    for (let i = 1; i < maxScan; i++) {
      if (stripInvisLead(lines[i]).trim() === '---') { endIdx = i; break; }
    }
    if (endIdx <= 1) return { fm: {}, body: text, fmLines: 0 };

    const root = {};
    const stack = [{ indent: -1, container: root, key: '' }];

    for (let i = 1; i < endIdx; i++) {
      const rawLine = stripInvisLead(lines[i]);
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const indent = rawLine.length - rawLine.replace(/^[ \t]+/, '').length;

      while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
        stack.pop();
      }
      const parent = stack[stack.length - 1];

      if (trimmed.startsWith('- ')) {
        const valStr = trimmed.slice(2).trim();
        let arrTarget = parent.container;
        if (!Array.isArray(arrTarget)) {
          // 如果上层是空对象，自动转为数组
          if (stack.length >= 2) {
            const grand = stack[stack.length - 2].container;
            if (grand && parent.key && Object.keys(arrTarget).length === 0) {
              arrTarget = [];
              grand[parent.key] = arrTarget;
              parent.container = arrTarget;
            }
          }
        }
        if (Array.isArray(arrTarget)) {
          const itemKv = valStr.match(/^([a-zA-Z_][a-zA-Z0-9_-]{0,32})\s*:\s*(.*)$/);
          if (itemKv && !/^https?$/i.test(itemKv[1])) {
            const obj = {};
            const ik = itemKv[1].trim(), ir = itemKv[2].trim();
            obj[ik] = ir === '' ? {} : parseYamlScalar(ir);
            arrTarget.push(obj);
            stack.push({ indent: indent + 1, container: obj, key: '' });
          } else {
            arrTarget.push(parseYamlScalar(valStr));
          }
        }
        continue;
      }

      const ci = trimmed.indexOf(':');
      if (ci <= 0) continue;
      const k = trimmed.slice(0, ci).trim();
      const rest = trimmed.slice(ci + 1).trim();
      if (!k || Array.isArray(parent.container)) continue;
      if (rest === '') {
        const child = {};
        parent.container[k] = child;
        stack.push({ indent, container: child, key: k });
      } else {
        parent.container[k] = parseYamlScalar(rest);
      }
    }

    return {
      fm: root,
      body: lines.slice(endIdx + 1).join('\n'),
      fmLines: endIdx + 1,
    };
  }

  function upsertFrontmatter(rawText, patchObj) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    const lines = text.split('\n');
    const hasFm = lines.length >= 3 && stripInvisLead(lines[0]).trim() === '---';
    let endIdx = -1;
    if (hasFm) {
      for (let i = 1; i < Math.min(lines.length, 205); i++) {
        if (stripInvisLead(lines[i]).trim() === '---') { endIdx = i; break; }
      }
    }
    const formatVal = (v) => {
      if (typeof v === 'boolean' || typeof v === 'number') return String(v);
      return JSON.stringify(String(v));
    };
    const entries = Object.entries(patchObj || {}).filter(([, v]) => v !== undefined && v !== null && v !== '');
    if (endIdx > 0) {
      const head = lines.slice(1, endIdx);
      const body = lines.slice(endIdx + 1).join('\n');
      for (const [k, v] of entries) {
        const re = new RegExp(`^${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:`);
        const idx = head.findIndex((l) => !/^[ \t]/.test(l) && re.test(l.trim()));
        const line = `${k}: ${formatVal(v)}`;
        if (idx >= 0) head[idx] = line;
        else head.push(line);
      }
      return `---\n${head.join('\n')}\n---\n${body}`;
    }
    const headLines = ['moyue: 3', ...entries.map(([k, v]) => `${k}: ${formatVal(v)}`)];
    return `---\n${headLines.join('\n')}\n---\n\n${text}`;
  }

  // ─── 3. 非破坏性 5 阶段净化、自定义屏蔽词/替换与 AI 文档内隔离引擎 ───
  const DEFAULT_PURIFY_CFG = {
    enabled: true,
    presets: {
      st_think: true,
      st_status: true,
      st_ooc: true,
      st_chat_meta: true,
      invis_strip: true,
      watermark_sites: true,
      naked_urls: true,
      forum_headers: true,
      tail_ads: true,
      fullwidth_norm: true,
      punct_norm: true,
      dedup_paras: true,
      ocr_fix: false,
      unwrap_hard_lines: false,
    },
    rules: [],
    exempt: {}, // { [normDocPath]: [ruleId, ...] }
  };

  const PRESET_GROUPS = [
    { id: 'st',    title: 'AI 聊天与酒馆（SillyTavern）' },
    { id: 'novel', title: '网文与爬虫广告净化' },
    { id: 'typo',  title: '排版规范与老 TXT 修复' },
  ];

  const PRESET_META = [
    { id: 'st_think', group: 'st', name: '隐藏 AI 思考过程标签', desc: '清理 <think> / <thinking> / <cot> / <thought> / <scratchpad> 思维链块（不伤代码块）' },
    { id: 'st_status', group: 'st', name: '隐藏酒馆状态栏与变量块', desc: '清理 <UpdateVariable> / <status> / <memory> / <summary> 及状态栏折叠块' },
    { id: 'st_ooc', group: 'st', name: '隐藏 OOC 旁白与系统指令', desc: '清理 (OOC: ...) / [System: ...] / <ooc> / <system> 戏外对话与系统提示' },
    { id: 'st_chat_meta', group: 'st', name: '清理酒馆导出时间戳头', desc: '隐藏「角色名 [2025-xx-xx]:」与聊天记录日期楼层头，连贯成小说正文' },
    { id: 'watermark_sites', group: 'novel', name: '常见水印与域名广告屏蔽', desc: '屏蔽常见转载水印、笔趣阁/顶点类站点广告与最新网址引导' },
    { id: 'naked_urls', group: 'novel', name: '隐藏正文裸露网址', desc: '隐藏夹杂的 http(s):// 与 www. 外链（不伤图片、链接和代码）' },
    { id: 'forum_headers', group: 'novel', name: '清理采集头信息', desc: '隐藏篇首/章首「发表于 / 只看该作者 / 本帖最后编辑」' },
    { id: 'tail_ads', group: 'novel', name: '清理章尾求票与导航广告', desc: '隐藏「上一章/目录/下一章 / 求月票推荐 / 读者群」' },
    { id: 'dedup_paras', group: 'novel', name: '折叠重复爬虫段落', desc: '自动折叠相邻或 3 段内高度重复的长段落' },
    { id: 'invis_strip', group: 'typo', name: '清理隐形干扰符与多余空行', desc: '清除防爬零宽字符并压缩连续多余空行' },
    { id: 'fullwidth_norm', group: 'typo', name: '全角英数规范为半角', desc: '将 Ａ-Ｚ０-９ 转为正常半角，保留中文标点' },
    { id: 'punct_norm', group: 'typo', name: '标点粘连修复', desc: '规范正文中的 ---- 为 ——、连续句点为 ……' },
    { id: 'ocr_fix', group: 'typo', name: '常见扫描错别字纠偏', desc: '修复高置信度错字（眼楮→眼睛、唿吸→呼吸、己经→已经等）' },
    { id: 'unwrap_hard_lines', group: 'typo', name: '老旧 TXT 硬换行智能合段', desc: '按句末标点与缩进智能合并 35 字硬折行，保护章标题与对话（默认关）' },
  ];

  const ST_THINK_TAGS = ['think', 'thinking', 'thought', 'cot', 'reasoning', 'scratchpad', 'reflection', 'inner_monologue'];
  const ST_STATUS_TAGS = ['updatevariable', 'status', 'status_block', 'status_bar', 'statusbar', 'memory', 'chat_summary', 'plot_summary', 'gamestate', 'char_status', 'variables', 'tracker'];
  const ST_OOC_TAGS = ['ooc', 'system', 'meta', 'instruction'];
  const ST_DETAILS_STATUS_RE = /<details\b[^>]{0,80}>\s*<summary\b[^>]{0,80}>[^<]{0,64}(?:状态栏?|变量|思考|思维链|记忆|面板|属性|好感|Status|Think(?:ing)?|Memory|Variable|HUD|Tracker)[^<]{0,64}<\/summary>[\s\S]*?<\/details>/gi;
  const ST_OOC_LINE_RE = /^\s*(?:[（(\[【]\s*(?:OOC|System|系统提示|旁白指令|导演指令)\s*[:：]?[^\n]{1,360}[）)\]】]|OOC\s*[:：][^\n]{1,360})\s*$/i;
  const ST_CHAT_META_LINE_RE = /^\s*(?:#{1,4}\s*)?(?:(?:User|Assistant|System|[A-Za-z0-9_\u4e00-\u9fa5·]{1,18})\s*[\[(（]\s*\d{4}[-/年]\d{1,2}[-/月]\d{1,2}[^\]）)\n]{0,24}[\])）]\s*[:：]?|(?:Send\s*Date|Sent|发送时间|时间)\s*[:：]\s*\d{4}[-/]\d{1,2}[-/]\d{1,2}[^\n]{0,24})\s*$/i;
  const SITE_WATERMARK_RE = /(?:最新网址\s*[:：]?\s*[a-zA-Z0-9._/-]{4,40}|记住本站域名\s*[:：]?\s*[a-zA-Z0-9._/-]{0,40}|请记住本站(?:域名|网址)?\s*[:：]?\s*[a-zA-Z0-9._/-]{0,40}|手机版阅读网址\s*[:：]?\s*[a-zA-Z0-9._/-]{0,40}|首发网址\s*[:：]?\s*[a-zA-Z0-9._/-]{0,40}|更多精彩(?:内容|章节)请访问\s*[a-zA-Z0-9._/-]{0,40}|(?:笔趣阁|顶点小说|全本小说网|八一中文网|无弹窗小说网)\s*(?:最新章节|免费阅读|无弹窗|www\.[a-zA-Z0-9._/-]{3,36}|m\.[a-zA-Z0-9._/-]{3,36})|章节不完整[，,]?请(?:百度|谷歌)搜索[^\n，。]{0,30})/gi;
  const NAKED_URL_RE = /(?:https?:\/\/|www\.)[a-zA-Z0-9._~:/?#[\]@!$&'()*+,;=%-]{4,180}/gi;
  const FORUM_HEADER_LINE_RE = /^\s*(?:发表于\s*\d{4}[-/年]|发帖时间\s*[:：]|本帖最后由.{1,40}编辑|只看该作者|倒序浏览|电梯直达|转发自\s*[:：]|来源\s*[:：]\s*(?:http|www)|作者\s*[:：]\s*.+\s+字数\s*[:：]|点击数?\s*[:：]\s*\d+|回复数?\s*[:：]\s*\d+|楼主\s*\d{4}-)/i;
  const TAIL_AD_LINE_RE = /^\s*(?:(?:上一[章页节]|目录|下一[章页节]|返回书页|加入书签|投票推荐|章节报错|投推荐票)\s*[|/｜·\s]*){2,}$|^\s*(?:本章完|（未完待续）|\(未完待续\)|未完待续[。.]*|PS\s*[:：]\s*(?:求月票|求推荐|求收藏|求订阅)[^\n]{0,60}|(?:书友|读者|交流)群\s*[:：]?\s*\d{6,12}[^\n]{0,20})\s*$|(?:请记住本书首发域名|天才一秒记住本站地址|手机版阅读网址|最新章节请访问|本章未完[，,]?点击下一页|求收藏[，,、]?求推荐|求月票|求推荐票|求打赏|喜欢本书请大家收藏|最快更新无错小说阅读)/i;
  const OCR_MAP = [
    ['眼楮', '眼睛'], ['唿吸', '呼吸'], ['己经', '已经'], ['自已', '自己'],
    ['时侯', '时候'], ['竞然', '竟然'], ['怎幺', '怎么'], ['什幺', '什么'],
  ];

  function isRegexSafe(pattern) {
    if (!pattern || pattern.length > 140) return false;
    // 静态拒检高危嵌套量词、重复分支与反向引用（防 ReDoS）
    if (/\([^)]*(?:[+*]|\{\d+,?\d*\})[^)]*\)[+*{]/.test(pattern)) return false;
    if (/\([^)]*\|[^)]*\)[+*{]/.test(pattern)) return false;
    if (/[+*]\s*[+*?]/.test(pattern)) return false;
    if (/\\[1-9]/.test(pattern)) return false;
    try { new RegExp(pattern); return true; } catch { return false; }
  }

  function parseRuleImportJson(rawStr) {
    const data = JSON.parse(String(rawStr || '').trim());
    const arr = Array.isArray(data) ? data : (Array.isArray(data.rules) ? data.rules : []);
    const out = [];
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      // 兼容 Legado replaceRule.json（字段 pattern / replacement / isRegex / isEnabled / name / group）
      const pattern = String(item.pattern || '').trim();
      if (!pattern) continue;
      const isReg = Boolean(item.isRegex || item.mode === 'regex');
      if (isReg && !isRegexSafe(pattern)) continue;
      const rep = item.replacement !== undefined ? String(item.replacement) : '';
      let action = item.action || (rep ? 'replace' : 'delete');
      if (!['delete', 'replace', 'hide_line', 'hide_block', 'mask'].includes(action)) action = rep ? 'replace' : 'delete';
      out.push({
        id: item.id || `imp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: String(item.name || pattern.slice(0, 18)),
        enabled: item.enabled !== undefined ? Boolean(item.enabled) : (item.isEnabled !== undefined ? Boolean(item.isEnabled) : true),
        group: String(item.group || '导入规则'),
        mode: isReg ? 'regex' : 'literal',
        pattern,
        endPattern: String(item.endPattern || ''),
        action,
        replacement: rep,
        scope: (item.scope && item.scope.type) ? item.scope : { type: 'global', targets: [] },
      });
    }
    return out;
  }

  function normalizeInlineRule(str, defaultAction) {
    const s = String(str || '').trim();
    if (!s) return null;
    if (defaultAction === 'replace' && s.includes('=>')) {
      const [lhs, rhs] = s.split('=>');
      const pat = lhs.trim();
      if (!pat) return null;
      const isRe = pat.startsWith('/') && pat.endsWith('/') && pat.length > 2;
      return {
        id: 'fm_rep_' + pat.slice(0, 16), name: '文档替换：' + pat.slice(0, 14),
        enabled: true, mode: isRe ? 'regex' : 'literal',
        pattern: isRe ? pat.slice(1, -1) : pat,
        action: 'replace', replacement: (rhs || '').trim(), fromDoc: true,
      };
    }
    const slashRe = s.startsWith('/') && s.endsWith('/') && s.length > 2;
    const anchorRe = !slashRe && defaultAction === 'hide_line' && (s.startsWith('^') || s.endsWith('$')) && isRegexSafe(s);
    const isRe = slashRe || anchorRe;
    return {
      id: 'fm_' + defaultAction + '_' + s.slice(0, 16),
      name: '文档隔离：' + s.slice(0, 14),
      enabled: true,
      mode: isRe ? 'regex' : 'literal',
      pattern: slashRe ? s.slice(1, -1) : s,
      action: defaultAction,
      replacement: '',
      fromDoc: true,
    };
  }

  function runPurifyPipeline(rawText, ctx) {
    const {
      docPath = '',
      purifyCfg = DEFAULT_PURIFY_CFG,
      dirCfg = {},
      viewMode = 'purify', // 'purify' | 'diff' | 'raw'
    } = ctx || {};

    const normalized = String(rawText || '').replace(/\r\n/g, '\n');
    const parsedFm = parseFrontmatterV3(normalized);
    const fm = parsedFm.fm || {};
    const fmRawHeader = parsedFm.fmLines > 0 ? normalized.split('\n').slice(0, parsedFm.fmLines).join('\n') + '\n' : '';
    let body = parsedFm.body;

    const report = {
      totalHits: 0,
      hiddenLines: 0,
      replacedCount: 0,
      isolatedCount: 0,
      dedupCount: 0,
      ruleStats: new Map(), // id -> { id, name, hits, fromDoc }
    };
    const addStat = (id, name, count = 1, fromDoc = false) => {
      if (!count) return;
      report.totalHits += count;
      const cur = report.ruleStats.get(id) || { id, name, hits: 0, fromDoc };
      cur.hits += count;
      report.ruleStats.set(id, cur);
    };

    if (viewMode === 'raw' || fm.purify === false || (!purifyCfg.enabled && !fm.block_words && !fm.hide_lines && !fm.replace_rules && !fm.filters)) {
      return { text: normalized, fm, report: finalizeReport(report) };
    }

    const isDiff = viewMode === 'diff';
    const exemptSet = new Set((purifyCfg.exempt && purifyCfg.exempt[docPath]) || []);
    const presets = Object.assign({}, DEFAULT_PURIFY_CFG.presets, purifyCfg.presets || {});
    if (Array.isArray(fm.purify_presets)) {
      for (const k of Object.keys(presets)) presets[k] = fm.purify_presets.includes(k);
    }

    // ── Stage 0: 保护罩（先清除正文已有私用区控制符，再冻结代码块、样式块、行内代码、图片、链接、HTML 标签壳） ──
    body = body.replace(/[\uE000-\uE003]/g, '');
    const prot = [];
    const freeze = (str) => {
      const idx = prot.length;
      prot.push(str);
      return `\uE000P${idx}\uE001`;
    };
    const unfreeze = (str) => str.replace(/\uE000P(\d+)\uE001/g, (_, idx) => prot[Number(idx)] || '');

    // 先处理 AI 文档内显式隔离块（:::hide ... :::、<!-- moyue-hide -->、%% ... %%、<!--hide:...-->），支持单书豁免
    if (!exemptSet.has('ai_isolate_block')) {
      body = body.replace(/^([ \t]*):::hide\b[^\n]*\n([\s\S]*?)^\1:::[ \t]*$/gm, (_, __, inner) => {
        report.isolatedCount++;
        addStat('ai_isolate_block', 'AI 文档隔离块（:::hide）', 1, true);
        if (isDiff) {
          const preview = inner.trim().replace(/\n+/g, ' / ').slice(0, 110);
          return `\uE002DIFFLINE|ai_isolate_block|AI 隔离块|${preview}\uE003`;
        }
        return '';
      });
    }
    if (!exemptSet.has('ai_isolate_comment')) {
      body = body.replace(/<!--\s*moyue-hide\s*-->([\s\S]*?)<!--\s*\/moyue-hide\s*-->/gi, (_, inner) => {
        report.isolatedCount++;
        addStat('ai_isolate_comment', 'AI 注释隔离块', 1, true);
        if (isDiff) {
          const preview = inner.trim().replace(/\n+/g, ' / ').slice(0, 110);
          return `\uE002DIFFLINE|ai_isolate_comment|AI 注释隔离|${preview}\uE003`;
        }
        return '';
      });
    }
    if (!exemptSet.has('ai_isolate_inline')) {
      body = body.replace(/<!--\s*hide\s*:\s*([\s\S]*?)-->/gi, (_, inner) => {
        report.isolatedCount++;
        addStat('ai_isolate_inline', 'AI 行内隔离', 1, true);
        if (isDiff) return `\uE002DIFFDEL|ai_isolate_inline|${inner.trim().slice(0, 80)}\uE003`;
        return '';
      });
    }

    // 冻结代码块与整块 <style>（防 punct_norm 将 var(--xxx) 误改为 var(——xxx)，同时保护代码示例里的酒馆标签）
    body = body.replace(/```[\s\S]*?```/g, (m) => freeze(m));
    body = body.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (m) => freeze(m));

    // 酒馆 / AI 聊天结构化标签块清理（在冻结普通 HTML 壳之前执行，确保状态栏 <details> 等可精准过滤）
    const stripPairedTags = (tags, ruleId, statName, diffTag) => {
      if (!body.includes('<')) return;
      const low = body.toLowerCase();
      for (const tag of tags) {
        if (!low.includes('<' + tag)) continue;
        const re = new RegExp(`<${tag}\\b[^>]{0,80}>([\\s\\S]*?)<\\/${tag}>`, 'gi');
        body = body.replace(re, (_, inner) => {
          report.isolatedCount++;
          addStat(ruleId, statName, 1);
          if (isDiff) {
            const preview = String(inner || '').trim().replace(/\n+/g, ' / ').slice(0, 100) || `<${tag}>`;
            return String(inner || '').includes('\n')
              ? `\n\uE002DIFFLINE|${ruleId}|${diffTag}|${preview}\uE003\n`
              : `\uE002DIFFDEL|${ruleId}|<${tag}> ${preview}\uE003`;
          }
          return '';
        });
      }
    };

    if (presets.st_think && !exemptSet.has('preset_st_think')) {
      stripPairedTags(ST_THINK_TAGS, 'preset_st_think', 'AI 思考过程标签', 'AI 思考');
    }
    if (presets.st_status && !exemptSet.has('preset_st_status')) {
      if (body.includes('<') && /<details\b/i.test(body)) {
        body = body.replace(ST_DETAILS_STATUS_RE, (m) => {
          report.isolatedCount++;
          addStat('preset_st_status', '酒馆状态栏与变量块', 1);
          if (isDiff) {
            const preview = m.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
            return `\n\uE002DIFFLINE|preset_st_status|状态栏|${preview}\uE003\n`;
          }
          return '';
        });
      }
      stripPairedTags(ST_STATUS_TAGS, 'preset_st_status', '酒馆状态栏与变量块', '状态变量');
      // 独立 <summary>...</summary> 摘要块（排除正常 HTML <details><summary> 折叠注记）
      if (body.includes('<') && body.toLowerCase().includes('<summary') && !/<details\b/i.test(body)) {
        stripPairedTags(['summary'], 'preset_st_status', '酒馆状态栏与变量块', '剧情摘要');
      }
    }
    if (presets.st_ooc && !exemptSet.has('preset_st_ooc')) {
      stripPairedTags(ST_OOC_TAGS, 'preset_st_ooc', 'OOC 旁白与系统指令', 'OOC/系统');
    }

    // 处理 Obsidian/AI %% ... %% 隐藏注释（多行与行内）
    if (!exemptSet.has('ai_isolate_pct')) {
      body = body.replace(/%%([\s\S]*?)%%/g, (_, inner) => {
        report.isolatedCount++;
        addStat('ai_isolate_pct', 'AI 隐藏备注（%%）', 1, true);
        if (isDiff) {
          const preview = inner.trim().replace(/\n+/g, ' ').slice(0, 90);
          return inner.includes('\n')
            ? `\uE002DIFFLINE|ai_isolate_pct|AI 备注隔离|${preview}\uE003`
            : `\uE002DIFFDEL|ai_isolate_pct|${preview}\uE003`;
        }
        return '';
      });
    }

    // 冻结行内代码、图片、Markdown 链接（含 http/https，防止裸链规则掏空链接）、HTML 标签壳
    body = body.replace(/`[^`\n]+`/g, (m) => freeze(m));
    body = body.replace(/!\[[^\]]*\]\([^)]+\)/g, (m) => freeze(m));
    body = body.replace(/\[[^\]\n]+\]\([^)]+\)/g, (m) => freeze(m));
    body = body.replace(/<(?:span|div|font|details|summary|style)\b[^>]*>/gi, (m) => freeze(m));
    body = body.replace(/<\/(?:span|div|font|details|summary|style)>/gi, (m) => freeze(m));

    // ── Stage 1: 9 项内置一键净化 ──
    if (presets.invis_strip && !exemptSet.has('preset_invis')) {
      const before = body;
      body = body.replace(/[\u200B\u200C\u200D\uFEFF\u2060\u00AD]/g, '');
      if (body !== before) addStat('preset_invis', '隐形干扰符清理', 1);
    }

    // 逐行执行行级预设（采集头/章尾广告/重复段）
    const lines = body.split('\n');
    const outLines = [];
    const recentLong = [];
    let linesSinceHeading = 0;

    for (let idx = 0; idx < lines.length; idx++) {
      let line = lines[idx];
      const tr = line.trim();
      const isHeading = /^(?:#{1,4}\s+|第\s*[零〇一二两兩三四五六七八九十百千万0-9]{1,7}\s*[章节拍回幕卷折部篇集话]|卷\s*[零〇一二两兩三四五六七八九十百0-9]{1,4}|(?:Chapter|Episode|Part|Act)\s+\d+)/i.test(tr);
      if (isHeading) linesSinceHeading = 0;
      else if (tr) linesSinceHeading++;

      if (presets.st_chat_meta && !exemptSet.has('preset_st_chat_meta') && tr && !tr.startsWith('\uE002') && ST_CHAT_META_LINE_RE.test(tr)) {
        report.hiddenLines++;
        addStat('preset_st_chat_meta', '酒馆导出时间戳头', 1);
        if (isDiff) outLines.push(`\uE002DIFFLINE|preset_st_chat_meta|聊天头|${tr.slice(0, 100)}\uE003`);
        continue;
      }

      if (presets.st_ooc && !exemptSet.has('preset_st_ooc') && tr && !tr.startsWith('\uE002') && ST_OOC_LINE_RE.test(tr)) {
        report.hiddenLines++;
        addStat('preset_st_ooc', 'OOC 旁白与系统指令', 1);
        if (isDiff) outLines.push(`\uE002DIFFLINE|preset_st_ooc|OOC/系统|${tr.slice(0, 100)}\uE003`);
        continue;
      }

      if (presets.forum_headers && !exemptSet.has('preset_forum') && (idx < 24 || linesSinceHeading <= 8) && FORUM_HEADER_LINE_RE.test(tr)) {
        report.hiddenLines++;
        addStat('preset_forum', '论坛/采集头信息', 1);
        if (isDiff) outLines.push(`\uE002DIFFLINE|preset_forum|采集头|${tr.slice(0, 100)}\uE003`);
        continue;
      }

      if (presets.tail_ads && !exemptSet.has('preset_tail') && TAIL_AD_LINE_RE.test(tr)) {
        report.hiddenLines++;
        addStat('preset_tail', '章尾广告/导航', 1);
        if (isDiff) outLines.push(`\uE002DIFFLINE|preset_tail|尾注广告|${tr.slice(0, 100)}\uE003`);
        continue;
      }

      // 相邻或 3 段内超 50 字完全重复段去重
      if (presets.dedup_paras && !exemptSet.has('preset_dedup') && tr.length >= 50 && !tr.startsWith('\uE000P') && !tr.startsWith('\uE002')) {
        const sig = tr.replace(/\s+/g, '');
        if (recentLong.includes(sig)) {
          report.dedupCount++;
          report.hiddenLines++;
          addStat('preset_dedup', '重复爬虫段落', 1);
          if (isDiff) outLines.push(`\uE002DIFFLINE|preset_dedup|重复段|${tr.slice(0, 90)}\uE003`);
          continue;
        }
        recentLong.push(sig);
        if (recentLong.length > 4) recentLong.shift();
      }

      // 行内站点水印
      let lineStripped = 0;
      if (presets.watermark_sites && !exemptSet.has('preset_watermark') && tr) {
        let wmHits = 0;
        line = line.replace(SITE_WATERMARK_RE, (m) => {
          wmHits++;
          return isDiff ? `\uE002DIFFDEL|preset_watermark|${m}\uE003` : '';
        });
        if (wmHits) { lineStripped += wmHits; addStat('preset_watermark', '网站水印屏蔽', wmHits); }
      }

      // 裸露外链 URL
      if (presets.naked_urls && !exemptSet.has('preset_urls') && (line.includes('://') || /www\./i.test(line))) {
        let uHits = 0;
        line = line.replace(NAKED_URL_RE, (m) => {
          uHits++;
          return isDiff ? `\uE002DIFFDEL|preset_urls|${m}\uE003` : '';
        });
        if (uHits) { lineStripped += uHits; addStat('preset_urls', '隐藏裸露网址', uHits); }
      }

      // 全角英数转半角
      if (presets.fullwidth_norm && !exemptSet.has('preset_fw') && /[Ａ-Ｚａ-ｚ０-９]/.test(line)) {
        line = line.replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
        addStat('preset_fw', '全角英数规范', 1);
      }

      // 标点粘连修复（跳过分隔线和表格对齐行）
      if (presets.punct_norm && !exemptSet.has('preset_punct') && !/^[\s|:-]{3,}$/.test(tr) && !tr.startsWith('---')) {
        const beforeP = line;
        line = line.replace(/([^-\s])-{2,4}([^-\s])/g, '$1——$2').replace(/\.{4,}/g, '……');
        if (line !== beforeP) addStat('preset_punct', '标点粘连修复', 1);
      }

      // 高置信度 OCR 错别字纠偏
      if (presets.ocr_fix && !exemptSet.has('preset_ocr')) {
        for (const [bad, good] of OCR_MAP) {
          if (line.includes(bad)) {
            let cnt = 0;
            line = line.split(bad).join(isDiff ? `\uE002DIFFREP|preset_ocr|${bad}|${good}\uE003` : good);
            cnt++;
            report.replacedCount += cnt;
            addStat('preset_ocr', '错别字纠偏', cnt);
          }
        }
      }

      // 仅当本行确实命中水印/裸链后只剩标点括弧废壳时，才顺手隐藏整行（严禁误吞 ::: / --- / ||| 等 MD 语法行）
      if (lineStripped > 0 && tr && !line.replace(/[\s()（）【】[\]<>《》·.,，。:：/|\\\-_=*]+/g, '')) {
        if (!isDiff) continue;
      }
      outLines.push(line);
    }

    body = outLines.join('\n');

    // 可选：老旧 TXT 硬换行智能合段（保护章标题、对话起行、缩进新段、列表与冻结代码块）
    if (presets.unwrap_hard_lines && !exemptSet.has('preset_unwrap')) {
      const hRe = /^(?:#{1,4}\s+|第\s*[零〇一二两兩三四五六七八九十百千万0-9]{1,7}\s*[章节拍回幕卷折部篇集话]|卷\s*[零〇一二两兩三四五六七八九十百0-9]{1,4}|(?:序章?|楔子|引子|尾声|番外|终章|后记|大结局)(?:[\s·・:：\-—]|$)|(?:Chapter|Episode|Part|Act)\s+\d+|【第)/i;
      const ul = body.split('\n');
      const merged = [];
      let unwrapHits = 0;
      for (let k = 0; k < ul.length; k++) {
        const cur = ul[k];
        if (!merged.length) { merged.push(cur); continue; }
        const prev = merged[merged.length - 1];
        const prevTr = prev.trim();
        const curTr = cur.trim();
        const canMerge = Boolean(
          prevTr && curTr
          && prevTr.length >= 22
          && !/[。！？…”』」：:；;—\uE001\uE003]$/.test(prevTr)
          && !/^(?:[ \t\u3000]{2,}|[#>\-*•`“「『"【\uE000\uE002]|\d+[.)、．]\s+)/.test(cur)
          && !hRe.test(prevTr)
          && !hRe.test(curTr)
          && !/^[-*_═─—]{3,}$/.test(prevTr)
          && !/^[-*_═─—]{3,}$/.test(curTr)
        );
        if (canMerge) {
          const needSpace = /[A-Za-z0-9]$/.test(prevTr) && /^[A-Za-z0-9]/.test(curTr);
          merged[merged.length - 1] = prev.replace(/[ \t]+$/, '') + (needSpace ? ' ' : '') + curTr;
          unwrapHits++;
        } else {
          merged.push(cur);
        }
      }
      if (unwrapHits) addStat('preset_unwrap', 'TXT 硬换行智能合段', unwrapHits);
      body = merged.join('\n');
    }

    // ── Stage 2: 收集并执行四级作用域自定义规则（全局 -> 目录 -> 单书 -> 文档 Frontmatter） ──
    const activeRules = [];
    const pushIfScoped = (r) => {
      if (!r || !r.enabled || !r.pattern) return;
      if (exemptSet.has(r.id)) return;
      const sc = r.scope || { type: 'global', targets: [] };
      if (sc.type === 'book') {
        if (!docPath || !(sc.targets || []).includes(docPath)) return;
      } else if (sc.type === 'dir') {
        if (!docPath || !(sc.targets || []).some((d) => docPath === d || docPath.startsWith(d + '/'))) return;
      }
      activeRules.push(r);
    };

    for (const r of (purifyCfg.rules || [])) pushIfScoped(r);
    for (const r of (dirCfg.rules || [])) pushIfScoped(Object.assign({ id: 'dir_' + (r.pattern || '').slice(0, 12), enabled: true }, r));

    // 文档 Frontmatter 规则（AI 可直接在 MD 里声明屏蔽/隐藏/替换）
    const fmBlocks = [].concat(fm.block_words || [], (fm.filters && fm.filters.block_words) || []);
    for (const w of fmBlocks) {
      const r = normalizeInlineRule(w, 'delete');
      if (r && !exemptSet.has(r.id)) activeRules.push(r);
    }
    const fmHideLines = [].concat(fm.hide_lines || [], (fm.filters && fm.filters.strip_lines) || []);
    for (const w of fmHideLines) {
      const r = normalizeInlineRule(w, 'hide_line');
      if (r && !exemptSet.has(r.id)) activeRules.push(r);
    }
    const fmReplaces = [].concat(fm.replace_rules || [], (fm.filters && fm.filters.replace) || []);
    for (const item of fmReplaces) {
      if (typeof item === 'string') {
        const r = normalizeInlineRule(item, 'replace');
        if (r && !exemptSet.has(r.id)) activeRules.push(r);
      } else if (item && item.find) {
        const rid = 'fm_rep_' + String(item.find).slice(0, 16);
        if (!exemptSet.has(rid)) {
          activeRules.push({
            id: rid, name: '文档替换：' + String(item.find).slice(0, 14),
            enabled: true, mode: item.regex ? 'regex' : 'literal',
            pattern: String(item.find), action: 'replace',
            replacement: String(item.replace !== undefined ? item.replace : (item.to !== undefined ? item.to : '')),
            fromDoc: true,
          });
        }
      }
    }
    if (fm.filters && fm.filters.mask && Array.isArray(fm.filters.mask.words)) {
      for (const w of fm.filters.mask.words) {
        const r = normalizeInlineRule(w, 'mask');
        if (r && !exemptSet.has(r.id)) activeRules.push(r);
      }
    }

    for (const rule of activeRules) {
      const deadline = Date.now() + 30; // 单条规则 30ms 防 ReDoS 熔断
      const isRe = rule.mode === 'regex';
      if (isRe && !isRegexSafe(rule.pattern)) continue;
      let re = null;
      try {
        re = isRe
          ? new RegExp(rule.pattern, 'gi')
          : new RegExp(rule.pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      } catch {
        continue;
      }

      if (rule.action === 'hide_block' && rule.endPattern) {
        const endRe = isRe
          ? (isRegexSafe(rule.endPattern) ? new RegExp(rule.endPattern, 'i') : null)
          : new RegExp(rule.endPattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
        if (!endRe) continue;
        const ls = body.split('\n');
        const nextLs = [];
        let hiding = false, buf = [];
        for (const l of ls) {
          if (Date.now() > deadline) { nextLs.push(l); continue; }
          if (!hiding && re.test(l)) {
            const matchEnd = re.lastIndex;
            re.lastIndex = 0;
            if (rule.pattern !== rule.endPattern && endRe.test(l.slice(matchEnd))) {
              report.hiddenLines += 1;
              addStat(rule.id, rule.name || rule.pattern, 1, rule.fromDoc);
              if (isDiff) nextLs.push(`\uE002DIFFLINE|${rule.id}|${rule.name || '屏蔽块'}|${l.trim().slice(0, 110)}\uE003`);
              continue;
            }
            hiding = true; buf = [l]; continue;
          }
          if (hiding) {
            buf.push(l);
            if (endRe.test(l)) {
              hiding = false;
              report.hiddenLines += buf.length;
              addStat(rule.id, rule.name || rule.pattern, 1, rule.fromDoc);
              if (isDiff) nextLs.push(`\uE002DIFFLINE|${rule.id}|${rule.name || '屏蔽块'}|${buf.join(' / ').slice(0, 110)}\uE003`);
              buf = [];
            }
            continue;
          }
          nextLs.push(l);
        }
        if (hiding && buf.length) nextLs.push(...buf);
        body = nextLs.join('\n');
        continue;
      }

      if (rule.action === 'hide_line') {
        const ls = body.split('\n');
        const nextLs = [];
        let hits = 0;
        for (const l of ls) {
          if (Date.now() > deadline) { nextLs.push(l); continue; }
          re.lastIndex = 0;
          if (l.trim() && !l.startsWith('\uE002DIFFLINE') && re.test(l)) {
            hits++;
            report.hiddenLines++;
            if (isDiff) nextLs.push(`\uE002DIFFLINE|${rule.id}|${rule.name || '整行屏蔽'}|${l.trim().slice(0, 100)}\uE003`);
          } else {
            nextLs.push(l);
          }
        }
        if (hits) addStat(rule.id, rule.name || rule.pattern, hits, rule.fromDoc);
        body = nextLs.join('\n');
        continue;
      }

      // 行内 delete / replace / mask
      let hits = 0;
      body = body.replace(re, (...args) => {
        if (Date.now() > deadline) return args[0];
        hits++;
        const match = args[0];
        if (rule.action === 'mask') {
          return `\uE002MASK|${match}\uE003`;
        }
        if (rule.action === 'replace') {
          report.replacedCount++;
          let repVal = String(rule.replacement || '');
          if (isRe && repVal.includes('$')) {
            repVal = repVal.replace(/\$(\d)/g, (_, n) => args[Number(n)] ?? '');
          }
          return isDiff ? `\uE002DIFFREP|${rule.id}|${match}|${repVal}\uE003` : repVal;
        }
        return isDiff ? `\uE002DIFFDEL|${rule.id}|${match}\uE003` : '';
      });
      if (hits) addStat(rule.id, rule.name || rule.pattern, hits, rule.fromDoc);
    }

    if (presets.invis_strip) {
      body = body.replace(/\n{3,}/g, '\n\n');
    }

    // ── Stage 3: 还原保护罩 ──
    body = unfreeze(body);
    return {
      text: fmRawHeader + body,
      fm,
      report: finalizeReport(report),
    };
  }

  function finalizeReport(rep) {
    return {
      totalHits: rep.totalHits,
      hiddenLines: rep.hiddenLines,
      replacedCount: rep.replacedCount,
      isolatedCount: rep.isolatedCount,
      dedupCount: rep.dedupCount,
      ruleStats: Array.from(rep.ruleStats.values()).sort((a, b) => b.hits - a.hits),
    };
  }

  // ─── 4. 四层安全沙箱：受控 moyue-css 局部样式清洗与作用域重写 ───
  const FORBIDDEN_SEL_RE = /(?:^|[\s,+~>])(?:html|body|#app|#homeView|#readerView|#scrollEl|#hudTop|#hudBot|#settingsSheet|#tocDrawer|#importSheet|#overlay|#modalOverlay|#confirmSaveSheet|#quickReadSheet|#lightbox|#toastEl|#moSplash|#bookSheet|#searchSheet|#sourceSheet|#purifySheet|#statsSheet|#exportSheet|#customThemeSheet|#collectionSheet|#autoBar|#selBar|#fnPop|#eyeCarePill|#lockDot|\.mo-hud|\.mo-sheet|\.mo-drawer|\.mo-toast|\.mo-overlay|\.mo-splash)/i;

  function sanitizeAndScopeDocCss(rawCss) {
    const src = String(rawCss || '').slice(0, 32768);
    if (!src.trim()) return '';
    // 第一层：词法消毒
    let clean = src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/<\/style/gi, '')
      .replace(/@(?:import|charset|namespace)\b[^;]*;?/gi, '')
      .replace(/url\s*\([^)]*\)/gi, 'none')
      .replace(/(?:expression|behavior|-moz-binding)\s*[:(][^;}\n]*/gi, '');

    const outRules = [];
    let ruleCount = 0;
    const kfNames = new Map();

    // 抽取并加前缀 @keyframes
    clean = clean.replace(/@keyframes\s+([a-zA-Z0-9_-]+)\s*\{((?:[^{}]|\{[^{}]*\})*)\}/gi, (_, name, kfBody) => {
      if (ruleCount >= 150) return '';
      const safeName = 'mo-doc-' + name.replace(/[^a-zA-Z0-9_-]/g, '');
      kfNames.set(name, safeName);
      ruleCount++;
      outRules.push(`@keyframes ${safeName}{${sanitizeDeclarations(kfBody, true)}}`);
      return '';
    });

    const ruleRe = /([^{}@]+)\{([^{}]+)\}/g;
    let m;
    while ((m = ruleRe.exec(clean)) !== null && ruleCount < 150) {
      const rawSel = m[1].trim();
      const rawBody = m[2].trim();
      if (!rawSel || !rawBody) continue;
      if (rawSel === ':root') {
        // 仅放行 --doc-* 变量映射到 #readerView
        const vars = [];
        for (const decl of rawBody.split(';')) {
          const ci = decl.indexOf(':');
          if (ci <= 0) continue;
          const k = decl.slice(0, ci).trim();
          const v = decl.slice(ci + 1).trim();
          if (k.startsWith('--doc-') && v && !/\\|url\(|expression|javascript|vbscript/i.test(v)) {
            vars.push(`${k}:${v}`);
          }
        }
        if (vars.length) { outRules.push(`#readerView{${vars.join(';')}}`); ruleCount++; }
        continue;
      }

      const sels = rawSel.split(',').map((s) => s.trim()).filter(Boolean).map((sel) => {
        if (/\\/.test(sel)) return null; // 拒绝 CSS 反斜杠转义绕过
        if (FORBIDDEN_SEL_RE.test(sel)) return null;
        if (/^#articleHost\b/.test(sel)) {
          if (/^#articleHost\s*[~+]/.test(sel) || /#articleHost[^,{]*[~+]/.test(sel)) return null;
          return sel;
        }
        return `#articleHost .mo-article ${sel}`;
      }).filter(Boolean);
      if (!sels.length) continue;

      const declStr = sanitizeDeclarations(rawBody, false, kfNames);
      if (declStr) {
        outRules.push(`${sels.join(',')}{${declStr}}`);
        ruleCount++;
      }
    }
    return outRules.join('\n');
  }

  function sanitizeDeclarations(raw, allowNestedFrames, kfNames) {
    if (allowNestedFrames) {
      return raw.replace(/([^{}]+)\{([^{}]+)\}/g, (_, k, b) => `${k.trim()}{${sanitizeDeclarations(b, false, kfNames)}}`);
    }
    const kept = [];
    for (const d of String(raw || '').split(';')) {
      const ci = d.indexOf(':');
      if (ci <= 0) continue;
      const k = d.slice(0, ci).trim().toLowerCase();
      let v = d.slice(ci + 1).trim();
      if (!k || !v) continue;
      if (/\\/.test(k) || /\\/.test(v)) continue; // 拒绝反斜杠转义（如 u\72 l() / fix\65 d）
      if (/url\(|image-set\(|expression|javascript|vbscript|@import|behavior|-moz-binding/i.test(v)) continue;
      if (k === 'position' && /\bfixed\b|\bsticky\b/i.test(v)) continue;
      if (k === 'z-index') {
        const n = parseInt(v, 10);
        v = String(isNaN(n) ? 1 : Math.max(0, Math.min(3, n)));
      }
      if (kfNames && kfNames.size && (k === 'animation' || k === 'animation-name')) {
        for (const [orig, prefixed] of kfNames.entries()) {
          v = v.replace(new RegExp(`\\b${orig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g'), prefixed);
        }
      }
      kept.push(`${k}:${v}`);
    }
    return kept.join(';');
  }

  // ─── 5. 智能旧文档原型侦测 + 无限多角色声部表（MD 显式声明 + 自动推理旧小说说话人分色） ───
  const AUTO_PALETTE_DARK = ['#74c7d6', '#e2be84', '#9ec9a6', '#c5a6e2', '#e09e94', '#86b5e8', '#d9b0c8', '#a8cc8c'];
  const AUTO_PALETTE_LIGHT = ['#1e6478', '#8f5129', '#2f6e52', '#6c4a8e', '#a34642', '#2d5c91', '#87486d', '#496e2c'];

  function hashIdx(str, len) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    return Math.abs(h) % len;
  }

  function detectArchetype(body, fm) {
    const req = fm && fm.reading && fm.reading.mode ? String(fm.reading.mode).toLowerCase() : (fm && fm.layout ? String(fm.layout).toLowerCase() : 'auto');
    if (req && req !== 'auto') return req;
    const sample = String(body || '').slice(0, 12000);
    const codeBlocks = (sample.match(/```/g) || []).length / 2;
    const lines = sample.split('\n').filter((l) => l.trim());
    if (!lines.length) return 'novel';
    let listTbl = 0, prefixDial = 0;
    for (const l of lines.slice(0, 120)) {
      const t = l.trim();
      if (/^(?:[-*•]\s+|\d+[.)]\s+|\|)/.test(t)) listTbl++;
      if (/^[\u4e00-\u9fa5A-Za-z]{1,6}\s*[：:]\s*\S/.test(t)) prefixDial++;
    }
    if (codeBlocks >= 2 || (listTbl / Math.min(lines.length, 120)) > 0.30) return 'tech';
    if (prefixDial >= 5) return 'script';
    return 'novel';
  }

  const SPEECH_VERB_STOP = new Set(['但是', '可是', '然后', '于是', '其实', '如果', '因为', '所以', '不过', '虽然', '自己', '对方', '大家', '众人', '男人', '女人', '少女', '少年', '突然', '忽然', '这时', '此时', '那人', '有人', '没有', '不是', '这个', '那个']);

  function buildVoiceRegistry(body, fm, isDark) {
    const palette = isDark ? AUTO_PALETTE_DARK : AUTO_PALETTE_LIGHT;
    const voices = Object.create(null); // id -> { id, label, color, line, bg, avatar, side, badge, style, quotes:[], prefixes:[] }
    const prefixMap = []; // [{ prefix, voice }]
    const quoteMap = []; // [{ open, close, voice }]
    const nameMap = new Map(); // speakerName -> voice

    const addVoice = (id, cfg) => {
      const fbCol = palette[hashIdx(id, palette.length)];
      const colDark = safeColor(cfg.colorDark || cfg.color_dark || cfg.color) || '';
      const colLight = safeColor(cfg.colorLight || cfg.color_light || cfg.color) || '';
      const activeCol = (isDark ? (colDark || colLight) : (colLight || colDark)) || fbCol;
      const lineDark = safeColor(cfg.lineDark || cfg.line_dark || cfg.line || colDark) || '';
      const lineLight = safeColor(cfg.lineLight || cfg.line_light || cfg.line || colLight) || '';
      const activeLine = (isDark ? (lineDark || lineLight) : (lineLight || lineDark)) || activeCol;
      const label = String(cfg.label || cfg.name || id);
      const aliases = Array.isArray(cfg.aliases) ? cfg.aliases.map((x) => String(x || '').trim()).filter(Boolean) : [];
      const rawPrefixes = Array.isArray(cfg.prefixes) ? cfg.prefixes.slice() : [];
      if (!rawPrefixes.length && (cfg.name || cfg.label || aliases.length)) {
        for (const nm of [label, ...aliases]) {
          if (nm) rawPrefixes.push(`${nm}：`, `${nm}:`);
        }
      }
      const v = {
        id,
        label,
        color: activeCol,
        colorDark: colDark || activeCol,
        colorLight: colLight || activeCol,
        line: activeLine,
        bg: safeColor(cfg.bg) || '',
        avatar: String(cfg.avatar || ''),
        side: cfg.side === 'right' ? 'right' : 'left',
        badge: Boolean(cfg.badge),
        style: String(cfg.style || 'normal'),
        quotes: Array.isArray(cfg.quotes) ? cfg.quotes : [],
        prefixes: rawPrefixes,
      };
      voices[id] = v;
      nameMap.set(v.label, v);
      nameMap.set(id, v);
      for (const al of aliases) nameMap.set(al, v);
      for (const p of v.prefixes) {
        if (p) prefixMap.push({ prefix: String(p), voice: v });
      }
      for (const q of v.quotes) {
        if (typeof q === 'string' && q.length === 2) {
          quoteMap.push({ open: q[0], close: q[1], voice: v });
        }
      }
    };

    if (fm && fm.voices && typeof fm.voices === 'object') {
      for (const [id, cfg] of Object.entries(fm.voices)) {
        if (cfg && typeof cfg === 'object') addVoice(id, cfg);
      }
    }

    // 自动扫描旧文档中的高频说话人（前缀「林微：」与说话动词「林微低声道：“……”」）
    const counts = new Map();
    const lines = String(body || '').split('\n');
    const maxScan = Math.min(lines.length, 600);
    const prefRe = /^([\u4e00-\u9fa5]{1,4})[：:]\s*["“『「\u4e00-\u9fa5]/;
    const verbBeforeRe = /(?:^|[，。！？\s])([\u4e00-\u9fa5]{2,3})(?:冷|轻|低|微|笑|沉|叹|急|柔|怒|忙|又|也|却|便|正)?(?:说|道|问|笑|喊|叹|回|答|叫|呢喃|低语|冷笑|笑道|问道|说道|开口)[道着了]?[：:,，]?\s*[“"『「]/g;
    const verbAfterRe = /[”"』」]\s*([\u4e00-\u9fa5]{2,3})(?:冷|轻|低|微|笑|沉|叹|急|柔)?(?:说|道|问|笑|喊|叹|回|答|冷笑|笑道|问道|说道)/g;

    for (let i = 0; i < maxScan; i++) {
      const t = lines[i].trim();
      if (!t || t.length > 360) continue;
      const pm = t.match(prefRe);
      if (pm && !SPEECH_VERB_STOP.has(pm[1])) {
        counts.set(pm[1], (counts.get(pm[1]) || 0) + 2);
      }
      let m;
      verbBeforeRe.lastIndex = 0;
      while ((m = verbBeforeRe.exec(t)) !== null) {
        if (!SPEECH_VERB_STOP.has(m[1])) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
      }
      verbAfterRe.lastIndex = 0;
      while ((m = verbAfterRe.exec(t)) !== null) {
        if (!SPEECH_VERB_STOP.has(m[1])) counts.set(m[1], (counts.get(m[1]) || 0) + 1);
      }
    }

    const sortedAuto = Array.from(counts.entries())
      .filter(([name, cnt]) => cnt >= 2 && !nameMap.has(name))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);

    sortedAuto.forEach(([name], idx) => {
      const color = palette[(Object.keys(voices).length + idx) % palette.length];
      addVoice('auto_' + idx, {
        label: name,
        color,
        prefixes: [name + '：', name + ':', '【' + name + '】'],
        side: name === '我' ? 'right' : 'left',
      });
    });

    prefixMap.sort((a, b) => b.prefix.length - a.prefix.length);

    function matchLineVoice(tr) {
      for (const item of prefixMap) {
        if (tr.startsWith(item.prefix)) return { voice: item.voice, matchedPrefix: item.prefix };
      }
      for (const item of quoteMap) {
        if (tr.startsWith(item.open) && tr.endsWith(item.close) && tr.length <= 420) {
          return { voice: item.voice, matchedPrefix: '' };
        }
      }
      // 说话动词归属（仅用于含引号的独立对话段）
      if (/[“"『「]/.test(tr) && tr.length <= 360) {
        for (const [name, v] of nameMap.entries()) {
          if (name.length < 2) continue;
          const idx = tr.indexOf(name);
          if (idx >= 0 && idx <= 12) {
            const after = tr.slice(idx + name.length, idx + name.length + 8);
            if (/[说道路问笑喊叹回答叫语开冷低轻微柔急忙][^\n]{0,5}[：:,，\s]*[“"『「]/.test(after)) {
              return { voice: v, matchedPrefix: '' };
            }
          }
        }
      }
      return null;
    }

    function getByNameOrId(key) {
      const k = String(key || '').trim();
      if (!k) return null;
      if (Object.prototype.hasOwnProperty.call(voices, k)) return voices[k];
      if (nameMap.has(k)) return nameMap.get(k);
      // 未登记角色按稳定哈希分配柔和色
      return {
        id: 'dyn_' + k,
        label: k,
        color: palette[hashIdx(k, palette.length)],
        line: palette[hashIdx(k, palette.length)],
        bg: '',
        avatar: k.slice(0, 1),
        side: k === '我' ? 'right' : 'left',
        badge: false,
        style: 'normal',
      };
    }

    return { voices, matchLineVoice, getByNameOrId };
  }

  // ─── 6. 容器头部参数解析：:::type [标题] {k=v ...} ───
  function parseContainerHeader(tr) {
    const m = tr.match(/^(:{3,4})\s*([a-zA-Z][a-zA-Z0-9_-]*)(?:\s+(.*))?$/);
    if (!m) return null;
    const fence = m[1];
    const kind = m[2].toLowerCase();
    let rest = (m[3] || '').trim();
    const attrs = {};
    const attrM = rest.match(/\{([^}]+)\}\s*$/);
    if (attrM) {
      rest = rest.slice(0, attrM.index).trim();
      const body = attrM[1];
      const kvRe = /([a-zA-Z0-9_-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s}]+))/g;
      let km;
      while ((km = kvRe.exec(body)) !== null) {
        attrs[km[1].toLowerCase()] = km[2] ?? km[3] ?? km[4] ?? '';
      }
    }
    return { fence, kind, title: rest, attrs };
  }

  // ─── 7. 虚拟安全媒体/字体 URL 构造 ───
  function buildMediaUrl(docPath, ref, token, thumbW = 0) {
    const clean = String(ref || '').trim();
    if (!clean) return '';
    if (/^(?:https?:|data:image\/(?:png|jpe?g|webp|gif|avif|bmp);)/i.test(clean)) return clean;
    if (!token) return clean; // 浏览器测试模式回退相对路径
    return `https://moyue.local/media?t=${encodeURIComponent(token)}&doc=${encodeURIComponent(docPath || '')}&ref=${encodeURIComponent(clean)}&w=${thumbW || 0}`;
  }

  function buildFontUrl(fontPath, token) {
    if (!fontPath || !token) return '';
    return `https://moyue.local/font?t=${encodeURIComponent(token)}&path=${encodeURIComponent(fontPath)}`;
  }

  // ─── 8. SillyTavern（酒馆）.jsonl 对话存档非破坏只读转换 ───
  function parseSillyTavernJsonl(rawText, docPath = '') {
    const src = String(rawText || '').replace(/^\uFEFF/, '');
    const isJsonlExt = /\.jsonl$/i.test(String(docPath || ''));
    const rawLines = src.split(/\r?\n/);
    const nonEmpty = [];
    for (let i = 0; i < rawLines.length; i++) {
      const tr = rawLines[i].trim();
      if (tr) nonEmpty.push(tr);
    }
    if (!nonEmpty.length) return null;
    if (!isJsonlExt && (!nonEmpty[0].startsWith('{') || !nonEmpty[0].endsWith('}'))) return null;

    let meta = null;
    const msgs = [];
    let parsedCount = 0;
    for (let i = 0; i < nonEmpty.length; i++) {
      const line = nonEmpty[i];
      if (!line.startsWith('{')) continue;
      let obj = null;
      try { obj = JSON.parse(line); } catch { continue; }
      if (!obj || typeof obj !== 'object') continue;
      parsedCount++;
      if (i === 0 && (obj.character_name !== undefined || obj.user_name !== undefined || obj.chat_metadata !== undefined) && obj.mes === undefined && obj.content === undefined) {
        meta = obj;
        continue;
      }
      if (obj.is_system === true && !obj.mes) continue;
      let text = '';
      if (Array.isArray(obj.swipes) && typeof obj.swipe_id === 'number' && typeof obj.swipes[obj.swipe_id] === 'string' && obj.swipes[obj.swipe_id].trim()) {
        text = obj.swipes[obj.swipe_id];
      } else if (typeof obj.mes === 'string') {
        text = obj.mes;
      } else if (typeof obj.content === 'string') {
        text = obj.content;
      } else if (typeof obj.text === 'string') {
        text = obj.text;
      } else if (typeof obj.message === 'string') {
        text = obj.message;
      }
      if (!text.trim()) continue;
      const role = String(obj.role || '').toLowerCase();
      const isUser = obj.is_user !== undefined ? Boolean(obj.is_user) : role === 'user';
      const isSys = Boolean(obj.is_system) || role === 'system';
      if (isSys) continue;
      const name = String(obj.name || (isUser ? (meta?.user_name || '我') : (meta?.character_name || (role === 'assistant' ? 'AI' : '角色')))).trim();
      msgs.push({ name, isUser, text: text.replace(/\r\n?/g, '\n').trim(), sendDate: String(obj.send_date || obj.created_at || '').trim() });
    }
    if (!msgs.length || (!isJsonlExt && parsedCount < 2)) return null;

    const baseName = String(docPath || '').split(/[\\/]/).pop().replace(/\.jsonl$/i, '') || '酒馆对话记录';
    const charName = String(meta?.character_name || '').trim();
    const userName = String(meta?.user_name || '').trim();
    const title = charName ? `${charName} · 对话记录` : baseName;
    const subtitleParts = [];
    if (userName && charName) subtitleParts.push(`${userName} × ${charName}`);
    subtitleParts.push(`共 ${msgs.length} 条记录`);
    if (meta?.create_date) subtitleParts.push(String(meta.create_date).slice(0, 16));

    const safeYaml = (v) => `"${String(v || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const out = [
      '---',
      `title: ${safeYaml(title)}`,
      `eyebrow: ${safeYaml('SillyTavern 酒馆存档')}`,
      `subtitle: ${safeYaml(subtitleParts.join(' · '))}`,
      'badge: 酒馆',
      'layout: novel',
      '---',
      '',
    ];

    const step = msgs.length <= 24 ? 4 : (msgs.length <= 80 ? 8 : 12);
    let actNum = 0;
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (i % step === 0) {
        actNum++;
        const firstLine = m.text.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
        out.push(`## 第 ${actNum} 幕 · ${m.name}${firstLine ? `（${firstLine}…）` : ''}`);
        out.push('');
      }
      if (m.isUser) {
        const single = !m.text.includes('\n') && m.text.length <= 90;
        out.push(single ? `${m.name}：「${m.text}」` : `**${m.name}**\n\n${m.text}`);
      } else {
        out.push(`**${m.name}**\n\n${m.text}`);
      }
      out.push('');
    }
    return { text: out.join('\n'), messageCount: msgs.length, title };
  }

  window.MoYueV3 = {
    DEFAULT_PURIFY_CFG,
    PRESET_GROUPS,
    PRESET_META,
    safeColor,
    safeBgOrGrad,
    ensureReadableColor,
    parseFrontmatterV3,
    upsertFrontmatter,
    isRegexSafe,
    parseRuleImportJson,
    runPurifyPipeline,
    sanitizeAndScopeDocCss,
    detectArchetype,
    buildVoiceRegistry,
    parseContainerHeader,
    buildMediaUrl,
    buildFontUrl,
    parseSillyTavernJsonl,
  };
})();
