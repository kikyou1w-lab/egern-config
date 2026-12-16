// 油管字幕翻简体中文 — Egern 脚本 v5（请求+响应双脚本共用本文件）
// v4 已真机通。v5 优化老板反馈的三件事：两层字幕、出来慢、不够准。
// 两层根源：油管自动字幕是「滚动两行」格式（json3 里每条主字幕后跟一条
// aAppend 换行事件，播放器把上一句和下一句叠着显示）；再叠 DualSubs 双语
// 模块就会同句重复两遍。v5 脚本侧全部处理：
//  1) json3 去掉 aAppend 滚动事件、每条时长封顶到下一条开始，只显示一层；
//  2) 相邻碎句（没说完的半句）合并成整句再翻，译文更准、闪烁更少；
//  3) 同一句重复出现只显示一次；去掉 >> 说话人标记、[음악] 类标注、
//     译文里夹的韩文残片；已是中文（被别的模块翻过）直接透传不二次翻。
// 提速：相同句子只翻一次（去重+全局缓存）、批次约3500字带上下文、
//  16 路并行。整轨一次返回，油管不给播放位置，没法只翻当前段，
//  只能把整轨总耗时压到最低（本地实测见汇报）。
// 准确：合并整句+整批带上下文翻；填 GEMINI_API_KEY 走 Gemini 更自然准确，
//  免费端点是机翻、质量有上限。钥匙只从模块环境变量读，绝不写死。
// 兜底不变：缺行保留原文、任何异常原样交回原字幕，绝不报错丢字幕。

export default async function (ctx) {
  const url = (ctx.request && ctx.request.url) || '';
  if (!url.includes('/api/timedtext')) return;

  if (!ctx.response) {
    const clean = stripParams(url);
    return clean !== url ? { url: clean } : undefined;
  }

  let original = null;
  let status = ctx.response.status || 200;
  const passthrough = () => {
    if (original === null) return;
    try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (e) {}
    return { status, headers: ctx.response.headers, body: original };
  };

  try {
    const langMatches = [...url.matchAll(/[?&]lang=([^&#]+)/g)];
    const lang = langMatches.length ? langMatches[langMatches.length - 1][1] : '';
    if (/^zh([_-]|$)/i.test(decodeURIComponent(lang))) return;

    let body = await ctx.response.text();
    original = body;

    if (status !== 200 || !body || body.trimStart().startsWith('<html') || body.trimStart().startsWith('<!DOCTYPE')) {
      const clean = stripParams(url);
      const resp = await ctx.http.get(clean, {
        headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
        timeout: 15000,
      }).catch(() => null);
      if (!resp || resp.status !== 200) return passthrough();
      body = await resp.text();
      if (!body || body.length < 10) return passthrough();
      original = body;
      status = 200;
    }
    if (!body || body.length < 10) return passthrough();

    const fmtMatches = [...url.matchAll(/[?&]fmt=([^&#]+)/g)];
    const fmt = (fmtMatches.length ? fmtMatches[fmtMatches.length - 1][1] : '').toLowerCase();
    let target = (ctx.env && ctx.env.TARGET_LANG) || 'zh-CN';
    if (/^zh-Hans$/i.test(target)) target = 'zh-CN';

    // items: [{pos, text}] pos 是该格式里的定位；rebuild(assign) assign: Map pos->文本
    let items = [];
    let rebuild = null;

    if (fmt === 'json3' || body.trimStart().startsWith('{')) {
      const data = JSON.parse(body);
      const events = data.events || [];
      events.forEach((e, i) => {
        if (!e.segs || e.aAppend) return; // aAppend 是滚动换行事件，去掉=只显示一层
        const t = cleanCue(e.segs.map(s => s.utf8 || '').join(''));
        if (t) items.push({ pos: i, text: t });
      });
      rebuild = (assign) => {
        const kept = [];
        events.forEach((e, i) => {
          if (e.aAppend) return;
          if (e.segs) e.segs = [{ utf8: assign.get(i) || '' }];
          kept.push(e);
        });
        // 时长封顶到下一条开始，避免上一句赖着不走叠成两层
        for (let k = 0; k < kept.length; k++) {
          const e = kept[k], nx = kept[k + 1];
          if (e.segs && nx && typeof e.tStartMs === 'number' && typeof nx.tStartMs === 'number') {
            const gap = nx.tStartMs - e.tStartMs;
            if (gap > 0) e.dDurationMs = Math.min(e.dDurationMs || gap, gap);
          }
        }
        data.events = kept;
        return JSON.stringify(data);
      };
    } else if (body.includes('WEBVTT')) {
      const lines = body.split('\n');
      let inCue = false;
      lines.forEach((ln, i) => {
        if (ln.includes('-->')) { inCue = true; return; }
        if (inCue && ln.trim() === '') { inCue = false; return; }
        if (inCue && ln.trim()) {
          const t = cleanCue(ln.replace(/<[^>]+>/g, ''));
          if (t) items.push({ pos: i, text: t });
        }
      });
      rebuild = (assign) => {
        assign.forEach((txt, li) => { lines[li] = txt; });
        return lines.join('\n');
      };
    } else {
      const re = /<(p|text)\b([^>]*)>([\s\S]*?)<\/\1>/g;
      const parts = [];
      let m, last = 0;
      while ((m = re.exec(body)) !== null) {
        const inner = m[3].replace(/<[^>]+>/g, '');
        const t = cleanCue(decodeXml(inner));
        parts.push({ head: body.slice(last, m.index), tag: m[1], attrs: m[2], text: t });
        if (t) items.push({ pos: parts.length - 1, text: t });
        last = m.index + m[0].length;
      }
      if (!parts.length) return passthrough();
      const tail = body.slice(last);
      rebuild = (assign) => {
        let out = '';
        parts.forEach((p, i) => {
          out += p.head + '<' + p.tag + p.attrs + '>' + encodeXml(assign.get(i) || '') + '</' + p.tag + '>';
        });
        return out + tail;
      };
    }

    if (!items.length) return passthrough();
    const joined = items.map(x => x.text).join('');
    const han = (joined.match(/[\u4e00-\u9fff]/g) || []).length;
    const hangul = (joined.match(/[\uac00-\ud7a3]/g) || []).length;
    if (han > joined.length * 0.2 && hangul < joined.length * 0.05) return passthrough(); // 已被翻成中文，不二次翻

    // 合并相邻碎句：上一组没以句末标点收尾且不长，就并到一组整句翻
    const groups = [];
    for (const it of items) {
      const g = groups[groups.length - 1];
      if (g && g.items.length < 2 && g.text.length < 40 && !/[。！？!?…~.]$/.test(g.text)) {
        g.items.push(it);
        g.text += ' ' + it.text;
      } else {
        groups.push({ items: [it], text: it.text });
      }
    }

    const translated = await Promise.race([
      translateAll(ctx, groups.map(g => g.text), target),
      new Promise(r => setTimeout(() => r(null), 22000)),
    ]);
    if (!translated) return passthrough();

    const assign = new Map();
    let prevShown = '';
    groups.forEach((g, k) => {
      let txt = cleanTranslated(translated[k] || '');
      if (txt && txt === prevShown) txt = ''; // 相邻同句只显示一次
      if (txt) prevShown = txt;
      g.items.forEach((it, j) => assign.set(it.pos, j === 0 ? txt : ''));
    });

    try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (e) {}
    return { status: 200, headers: ctx.response.headers, body: rebuild(assign) };
  } catch (e) {
    return passthrough();
  }
}

// 原文清理：去 >> 说话人标记、[음악] 类标注、多余空白
function cleanCue(s) {
  return String(s)
    .replace(/>>/g, ' ')
    .replace(/\[[^\]]{0,20}\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// 译文清理：去 >>、条内重复句、夹带的韩文残片（纯韩文=翻译失败，保留原文不空白）
function cleanTranslated(s) {
  let t = String(s).replace(/>>/g, ' ').replace(/\s+/g, ' ').trim();
  // 同一条内整句重复两遍（如「啊，事情发生了。啊，事情发生了。」）只留一遍
  const parts = t.split(/(?<=[。！？!?])/).map(x => x.trim()).filter(Boolean);
  const seen = new Set(), uniq = [];
  for (const p of parts) { if (!seen.has(p)) { seen.add(p); uniq.push(p); } }
  t = uniq.join('');
  if (/[\u4e00-\u9fff]/.test(t)) {
    t = t.replace(/[\uac00-\ud7a3\u1100-\u11ff]+/g, ' ').replace(/\s+/g, ' ')
         .replace(/\s+([，。！？、])/g, '$1').trim();
  }
  return t;
}

function stripParams(url) {
  return url
    .replace(/([?&])(tlang|subtype)=[^&#]*&/g, '$1')
    .replace(/[?&](tlang|subtype)=[^&#]*$/, '');
}

function decodeXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
}
function encodeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function translateAll(ctx, cues, target) {
  // 相同句子只翻一次；全局缓存跨请求复用（上下文不保留也无害）
  const cache = (globalThis.__ytZhCache ||= new Map());
  const uniq = [], seen = new Map();
  cues.forEach((c, i) => {
    if (cache.has(c)) { seen.set(i, cache.get(c)); }
    else if (!seen.has('u:' + c)) { seen.set('u:' + c, uniq.length); uniq.push(c); }
  });
  let uniqTr = uniq.slice();
  if (uniq.length) {
    const batches = [];
    let cur = [], len = 0;
    for (const c of uniq) {
      if (len + c.length > 3500 && cur.length) { batches.push(cur); cur = []; len = 0; }
      cur.push(c); len += c.length + 8;
    }
    if (cur.length) batches.push(cur);

    const deadline = Date.now() + 25000;
    const results = new Array(batches.length).fill(null);
    let next = 0, anyOk = false;
    async function worker() {
      while (next < batches.length) {
        if (Date.now() > deadline) return;
        const i = next++;
        const tr = await translateBatch(ctx, batches[i], target).catch(() => null);
        if (tr) { results[i] = tr; anyOk = true; }
      }
    }
    await Promise.all(Array.from({ length: Math.min(16, batches.length) }, worker));
    if (!anyOk && !seen.size) return null;
    uniqTr = [];
    batches.forEach((b, i) => uniqTr.push(...(results[i] || b)));
    uniq.forEach((c, i) => { if (uniqTr[i] && uniqTr[i] !== c) cache.set(c, uniqTr[i]); });
    if (cache.size > 5000) cache.clear();
  }
  return cues.map((c, i) => cache.get(c) || uniqTr[seen.get('u:' + c)] || c);
}

async function translateBatch(ctx, batch, target) {
  const key = ctx.env && ctx.env.GEMINI_API_KEY;
  if (key) {
    const r = await translateGemini(ctx, batch, target, key).catch(() => null);
    if (r) return r;
  }
  const r = await translateClients5(ctx, batch, target).catch(() => null);
  if (r) return r;
  return translateGoogleAlt(ctx, batch, target).catch(() => null);
}

function numbered(batch) {
  return batch.map((t, i) => '[' + i + '] ' + t.replace(/\n/g, ' ')).join('\n');
}
function parseNumbered(text, batch) {
  const out = batch.slice();
  let hit = 0;
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*\[(\d+)\]\s*(.*)$/);
    if (m && +m[1] < batch.length && m[2].trim()) { out[+m[1]] = m[2].trim(); hit++; }
  }
  return hit > batch.length * 0.5 ? out : null;
}

async function translateClients5(ctx, batch, target) {
  const resp = await ctx.http.post(
    'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=' + encodeURIComponent(target),
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'q=' + encodeURIComponent(numbered(batch)),
      timeout: 20000,
    });
  if (!resp || resp.status !== 200) return null;
  const data = await resp.json();
  const text = (data && data[0] && data[0][0]) || '';
  return text ? parseNumbered(text, batch) : null;
}

async function translateGoogleAlt(ctx, batch, target) {
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl='
    + encodeURIComponent(target) + '&dt=t&q=' + encodeURIComponent(numbered(batch));
  const resp = await ctx.http.get(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    timeout: 15000,
  });
  if (!resp || resp.status !== 200) return null;
  const data = await resp.json();
  const text = (data[0] || []).map(x => x[0] || '').join('');
  return parseNumbered(text, batch);
}

async function translateGemini(ctx, batch, target, key) {
  const model = (ctx.env && ctx.env.GEMINI_MODEL) || 'gemini-2.5-flash';
  const prompt = '你是字幕翻译。把下面带编号的字幕逐行翻译成简体中文。要求：'
    + '结合上下文理解再翻，口语自然像人说话，不要生硬直译，不要漏译或加戏；'
    + '人名、专名保持一致；严格保持每行开头的 [编号] 不变，一行一条，不要加任何解释。\n'
    + numbered(batch);
  const resp = await ctx.http.post(
    'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
    {
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: { contents: [{ parts: [{ text: prompt }] }] },
      timeout: 20000,
    });
  if (!resp || resp.status !== 200) return null;
  const data = await resp.json();
  const text = (((data.candidates || [])[0] || {}).content || {}).parts
    ? data.candidates[0].content.parts.map(p => p.text || '').join('') : '';
  return parseNumbered(text, batch);
}
