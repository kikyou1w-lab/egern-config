// 油管字幕翻简体中文 — Egern 脚本 v10（请求+响应双脚本共用本文件）
// v10 提速（真实轨662条/6908字实测）：端点单请求延迟2.5~7秒且与批次大小关系不大，
//  并行越多单请求越慢（服务端按IP排队），双路竞速复制请求反而更慢；v9的6批3并行
//  要跑2波。v10：①机翻改12000字大批次（本轨单批一次请求）；②Gemini改整轨单次
//  调用、立即与机翻整轨竞速，去掉1.2秒延迟（原来每批各调一次Gemini又慢又耗额度）；
//  ③修编号解析：机翻会把[99]翻成【99】，旧解析丢行（单批实测丢118/604行）。
// v7 真机报「载入字幕时发生错误」：Gemini 大批次+多模型重试+二次重试最坏拖约40秒，
//  播放器等不及先报错。v8 硬总时限12秒必返回：Gemini限时、失败立刻落回免费机翻、
//  机翻也失败原样透传；长轨自动跳过Gemini走机翻求快；空字幕用空格占位防播放器解析报错。
// v6 真机反馈：仍两行相同中文叠着、中间夹韩文残片（DualSubs 已关，是本脚本问题）。
// 根源：①自动字幕 cue 时长互相重叠，播放器把相邻两条同时叠着显示；
//  ②cue 内多 seg/换行含上一行滚动重复，整段翻译后同一句出现两遍；
//  ③译文夹带韩文残片没清净，个别翻失败的 cue 还回填了韩文原文。
// v7 改法（每 cue 只出一行中文，开始时间原样不动）：
//  1) cue 内换行逐行去重、重复句/整组重复去重；
//  2) 时长封顶到下一条开始（只提前结束、不挪开始），相邻 cue 不再重叠叠层；
//  3) 译文强制单行、去韩文残片、去重复句；翻失败残留韩文的重试一次，
//     仍是韩文就留空，绝不把韩文原文塞回去；
//  4) json3/srv3/vtt 三格式都按 cue 分组处理，vtt 多行 cue 只输出一行。
// Gemini 准确度修复：旧模型 gemini-2.5-flash 已下线、免费层限流严，
//  v6 用 16 路并行打 Gemini 大概率被限流后静默落回免费机翻，所以不准。
//  v7 换现行免费模型链自动兜底、Gemini 改大批次低并行、失败弹通知明说
//  落回机翻（不再静默）、提示词加强上下文与口语。钥匙只从环境变量读。
// v8 真机反馈：选韩语只有韩文没中文、不报错。根源：Gemini 串行先等5秒失败，
//  再落回机翻时大批次(3000字)高并行被端点限流/超时，整轨翻译全失败静默透传韩文，
//  且失败通知在透传前没机会弹。本地真实轨复现坐实（525条/7078字全透传）。
// v9 改法：①Gemini 与免费机翻同批竞速，谁先出中文用谁，不串行浪费时间；
//  ②批次降到1500字、4路并行，防端点限流；③失败批次拆半重试+备用端点；
//  ④全失败/部分失败必弹通知明说原因，绝不静默透传；⑤缓存只存含中文的译文防污染。
// 兜底不变：整体异常原样交回原字幕，绝不报错丢字幕。

export default async function (ctx) {
  const url = (ctx.request && ctx.request.url) || '';
  if (!url.includes('/api/timedtext')) return;

  if (!ctx.response) {
    const clean = stripParams(url);
    return clean !== url ? { url: clean } : undefined;
  }

  const t0 = Date.now();
  const deadline = t0 + 12000; // 硬总时限：12秒内必返回，绝不让播放器等到报错
  const remain = () => deadline - Date.now();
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
        timeout: Math.max(1000, Math.min(5000, remain() - 6000)),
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
      const mainIdx = [];
      events.forEach((e, i) => {
        if (e.aAppend) return; // 滚动换行事件，去掉=只显示一层
        if (e.segs) mainIdx.push(i);
        const t = e.segs ? cleanCue(e.segs.map(s => s.utf8 || '').join('')) : '';
        if (t) items.push({ pos: i, text: t });
      });
      const nextStart = new Map();
      mainIdx.forEach((idx, k) => {
        const nxt = mainIdx[k + 1];
        if (nxt !== undefined && events[nxt].tStartMs !== undefined) nextStart.set(idx, events[nxt].tStartMs);
      });
      rebuild = (assign) => {
        const kept = [];
        events.forEach((e, i) => {
          if (e.aAppend) return;
          if (e.segs) {
            e.segs = [{ utf8: assign.get(i) || ' ' }]; // 每 cue 只一个 seg、一行；空用空格防播放器报错
            // 时长封顶到下一条开始：开始时间不动，只防相邻 cue 重叠叠层
            const ns = nextStart.get(i);
            if (ns !== undefined && e.tStartMs !== undefined && e.dDurationMs) {
              const cap = ns - e.tStartMs;
              if (cap > 0 && e.dDurationMs > cap) e.dDurationMs = cap;
            }
          }
          kept.push(e);
        });
        data.events = kept;
        return JSON.stringify(data);
      };
    } else if (body.includes('WEBVTT')) {
      const lines = body.split('\n');
      const cues = []; // {timingIdx, lineIdxs, startMs, endMs}
      for (let i = 0; i < lines.length; i++) {
        if (!lines[i].includes('-->')) continue;
        const m = lines[i].match(/(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3})/);
        const lineIdxs = [];
        for (let j = i + 1; j < lines.length && lines[j].trim() !== ''; j++) lineIdxs.push(j);
        cues.push({
          timingIdx: i, lineIdxs,
          startMs: m ? vttMs(m[1]) : null, endMs: m ? vttMs(m[2]) : null,
        });
        i += lineIdxs.length;
      }
      cues.forEach((c) => {
        if (!c.lineIdxs.length) return;
        const raw = c.lineIdxs.map(li => lines[li].replace(/<[^>]+>/g, '')).join('\n');
        const t = cleanCue(raw);
        if (t) items.push({ pos: c.lineIdxs[0], text: t });
      });
      rebuild = (assign) => {
        const out = lines.slice();
        cues.forEach((c, k) => {
          if (!c.lineIdxs.length) return;
          out[c.lineIdxs[0]] = assign.get(c.lineIdxs[0]) || ' '; // 空行会截断vtt cue，用空格
          for (let x = 1; x < c.lineIdxs.length; x++) out[c.lineIdxs[x]] = ''; // 多行 cue 只留一行
          const nxt = cues[k + 1];
          if (nxt && c.startMs !== null && c.endMs !== null && nxt.startMs !== null
              && c.endMs > nxt.startMs && nxt.startMs > c.startMs) {
            out[c.timingIdx] = out[c.timingIdx].replace(
              /(-->\s*)\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}/, '$1' + vttStamp(nxt.startMs));
          }
        });
        return out.join('\n');
      };
    } else {
      // srv3 / srv1：<p t=".." d=".."><s>..</s>..</p> 或 <text start dur>
      const re = /<(p|text)\b([^>]*)>([\s\S]*?)<\/\1>/g;
      const parts = [];
      let m, last = 0;
      while ((m = re.exec(body)) !== null) {
        const inner = m[3].replace(/<s\b[^>]*>/g, '').replace(/<\/s>/g, '\n').replace(/<[^>]+>/g, '');
        const t = cleanCue(decodeXml(inner));
        parts.push({ head: body.slice(last, m.index), tag: m[1], attrs: m[2], text: t });
        if (t) items.push({ pos: parts.length - 1, text: t });
        last = m.index + m[0].length;
      }
      if (!parts.length) return passthrough();
      const tail = body.slice(last);
      const attrNum = (attrs, name) => {
        const mm = attrs.match(new RegExp('\\b' + name + '="([\\d.]+)"'));
        return mm ? parseFloat(mm[1]) : null;
      };
      rebuild = (assign) => {
        let out = '';
        parts.forEach((p, i) => {
          let attrs = p.attrs;
          const t0 = attrNum(attrs, 't'), d0 = attrNum(attrs, 'd');
          const nxt = parts[i + 1];
          if (t0 !== null && d0 !== null && nxt) {
            const nt = attrNum(nxt.attrs, 't');
            if (nt !== null && nt > t0 && d0 > nt - t0) {
              attrs = attrs.replace(/\bd="[\d.]+"/, 'd="' + Math.round(nt - t0) + '"');
            }
          }
          out += p.head + '<' + p.tag + attrs + '>' + encodeXml(assign.get(i) || ' ') + '</' + p.tag + '>';
        });
        return out + tail;
      };
    }

    if (!items.length) return passthrough();
    items = items.filter(it => it.text);
    if (!items.length) return passthrough();
    const joined = items.map(x => x.text).join('');
    const han = (joined.match(/[\u4e00-\u9fff]/g) || []).length;
    const hangul = (joined.match(/[\uac00-\ud7a3]/g) || []).length;
    if (han > joined.length * 0.2 && hangul < joined.length * 0.05) return passthrough(); // 已是中文，不二次翻

    ctx.__ytStats = { geminiOk: 0, geminiFail: 0, fallback: 0, lastStatus: 0, errors: [] };
    const translated = await Promise.race([
      translateAll(ctx, items.map(it => it.text), target, false, deadline - 400),
      new Promise(r => setTimeout(() => r(null), Math.max(500, remain()))),
    ]);
    if (!translated) { notifyState(ctx, 0, items.length); return passthrough(); }

    // 个别 cue 译文仍残留韩文（翻失败）：单独重试一次
    const badIdx = [];
    translated.forEach((t, k) => {
      if (/[\uac00-\ud7a3]/.test(t || '') && !/[\u4e00-\u9fff]/.test(t || '')) badIdx.push(k);
    });
    if (badIdx.length && badIdx.length < items.length && remain() > 3000) {
      const retry = await Promise.race([
        translateAll(ctx, badIdx.map(k => items[k].text), target, true, deadline),
        new Promise(r => setTimeout(() => r(null), Math.max(500, remain() - 300))),
      ]).catch(() => null);
      if (retry) badIdx.forEach((k, x) => { if (retry[x]) translated[k] = retry[x]; });
    }

    const assign = new Map();
    items.forEach((it, k) => {
      let txt = cleanTranslated(translated[k] || '');
      if (!txt) {
        // 译文为空/只剩韩文残片：留空，绝不回填韩文原文（截图里的韩文残片就是这么来的）
        txt = /[\uac00-\ud7a3]/.test(it.text) ? '' : it.text;
      }
      assign.set(it.pos, txt);
    });

    const hanCues = [...assign.values()].filter(t => /[\u4e00-\u9fff]/.test(t)).length;
    notifyState(ctx, hanCues, items.length);
    try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (e) {}
    return { status: 200, headers: ctx.response.headers, body: rebuild(assign) };
  } catch (e) {
    return passthrough();
  }
}

// 原文清理：cue 内换行逐行去重、重复句去重、去 >> 和 [음악] 类标注，压成一行
function cleanCue(s) {
  const lines = String(s).split(/\r?\n/).map(ln =>
    ln.replace(/>>/g, ' ').replace(/\[[^\]]{0,20}\]/g, ' ').replace(/\s+/g, ' ').trim()
  ).filter(Boolean);
  const uniqLines = [];
  for (const ln of lines) {
    if (uniqLines.includes(ln)) continue;
    // 后一行包含前一行（滚动累积）：只留更长的那行
    const prevIdx = uniqLines.findIndex(p => ln.startsWith(p) && ln.length > p.length);
    if (prevIdx >= 0) { uniqLines[prevIdx] = ln; continue; }
    if (uniqLines.some(p => p.startsWith(ln) && p.length > ln.length)) continue;
    uniqLines.push(ln);
  }
  return dedupeSentences(uniqLines.join(' '));
}

// 重复句去重：连续相同句只留一遍；整段正好是同一句重复两遍也只留一遍
function dedupeSentences(t) {
  let s = String(t).replace(/\s+/g, ' ').trim();
  if (!s) return s;
  const half = s.length / 2;
  if (Number.isInteger(half) && s.slice(0, half) === s.slice(half)) s = s.slice(0, half).trim();
  const compact = s.replace(/\s+/g, '');
  if (compact.length % 2 === 0 && compact.slice(0, compact.length / 2) === compact.slice(compact.length / 2)) {
    s = compact.slice(0, compact.length / 2);
  }
  let parts = s.split(/(?<=[。！？.!?])\s*/).filter(Boolean);
  // 整组句子重复两遍（如「A。B？C A。B？C」）只留一遍
  for (let p = 1; p * 2 <= parts.length; p++) {
    const head = parts.slice(0, p).map(x => x.trim()).join('|');
    const tail = parts.slice(p, p * 2).map(x => x.trim()).join('|');
    if (head === tail) { parts = parts.slice(0, p).concat(parts.slice(p * 2)); p = 0; }
  }
  const out = [];
  for (const p of parts) {
    if (out.length && out[out.length - 1].trim() === p.trim()) continue;
    out.push(p);
  }
  return out.join(' ').replace(/\s+([，。！？、])/g, '$1').trim();
}

// 译文清理：强制单行、去韩文残片、去重复句、去残留符号碎片
function cleanTranslated(s) {
  let t = String(s).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  t = [...new Set(t)].join(' ');
  t = t.replace(/>>/g, ' ');
  // 韩文残片一律清掉（含夹在中文中间的），连带清掉它前后的孤立符号
  t = t.replace(/[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f]+/g, ' ');
  t = t.replace(/(^|\s)[\-~·•]+(?=\s|$)/g, ' ');
  t = dedupeSentences(t);
  t = t.replace(/^[\s\-~，。！？、,.!?]+/, '').replace(/\s+/g, ' ').trim();
  if (!/[\u4e00-\u9fffA-Za-z0-9]/.test(t)) return '';
  return t;
}

function vttMs(stamp) {
  const p = stamp.replace(',', '.').split(':').map(Number);
  if (p.length === 3) return ((p[0] * 60 + p[1]) * 60 + p[2]) * 1000;
  if (p.length === 2) return (p[0] * 60 + p[1]) * 1000;
  return null;
}
function vttStamp(ms) {
  const total = Math.max(0, Math.round(ms));
  const h = Math.floor(total / 3600000), mi = Math.floor(total % 3600000 / 60000);
  const sec = Math.floor(total % 60000 / 1000), mmm = total % 1000;
  const pad = (n, l) => String(n).padStart(l, '0');
  return pad(h, 2) + ':' + pad(mi, 2) + ':' + pad(sec, 2) + '.' + pad(mmm, 3);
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

function geminiKey(ctx) {
  const env = ctx.env || {};
  const raw = env.GEMINI_API_KEY || env.GEMINI_KEY || env.GOOGLE_API_KEY || '';
  return String(raw).trim().replace(/^["']|["']$/g, '');
}

// 翻译失败/部分失败必弹通知明说原因，绝不静默透传韩文
function notifyState(ctx, hanCues, total) {
  try {
    const st = ctx.__ytStats || {};
    const key = geminiKey(ctx);
    let msg = null;
    if (hanCues === 0) {
      msg = '翻译全失败，已显示原字幕。原因：' + ((st.errors || []).slice(0, 3).join('；') || '翻译端点无响应')
        + (key ? '（Gemini 状态 ' + (st.lastStatus || '无响应') + '）' : '');
    } else if (hanCues < total * 0.5) {
      msg = '只翻出一部分（' + hanCues + '/' + total + ' 条），多半是翻译端点限流，稍后重选字幕再试';
    } else if (key && !st.geminiOk && st.geminiFail) {
      msg = 'Gemini 没生效，已用免费机翻（状态 ' + (st.lastStatus || '无响应') + '），检查钥匙或免费额度';
    }
    if (!msg) return;
    const now = Date.now();
    if (globalThis.__ytZhNotifyAt && now - globalThis.__ytZhNotifyAt < 3 * 60 * 1000) return;
    globalThis.__ytZhNotifyAt = now;
    if (ctx.notify) ctx.notify({ title: '油管字幕翻译', body: msg, sound: false, duration: 6 });
  } catch (e) {}
}

async function translateAll(ctx, cues, target, noCache, deadline) {
  const cache = (globalThis.__ytZhCacheV9 ||= new Map());
  const uniq = [], seen = new Map();
  cues.forEach((c, i) => {
    if (!noCache && cache.has(c)) { seen.set(i, cache.get(c)); }
    else if (!seen.has('u:' + c)) { seen.set('u:' + c, uniq.length); uniq.push(c); }
  });
  let uniqTr = uniq.slice();
  if (uniq.length) {
    if (!deadline) deadline = Date.now() + 11000;
    const totalChars = uniq.reduce((a, c) => a + c.length, 0);
    const makeBatches = (size) => {
      const out = []; let cur = [], len = 0;
      for (const c of uniq) {
        if (len + c.length + 8 > size && cur.length) { out.push(cur); cur = []; len = 0; }
        cur.push(c); len += c.length + 8;
      }
      if (cur.length) out.push(cur);
      return out;
    };
    // 机翻：12000字大批次（本轨单批一次请求，实测请求数越少越快，并行复制竞速反而排队更慢）
    const machine = runBatches(ctx, makeBatches(12000), target, deadline,
      (b) => translateMachineBatch(ctx, b, target, deadline));
    // Gemini：整轨单次调用立即竞速，不再每批调一次、也不延迟1.2秒；
    // 超长轨拆7000字大批次并行。谁先完整出中文用谁。
    const racers = [machine];
    if (geminiKey(ctx) && totalChars <= 20000) {
      racers.push(runBatches(ctx, makeBatches(7000), target, deadline,
        (b) => translateGemini(ctx, b, target, geminiKey(ctx), deadline)
          .catch(e => { noteErr(ctx, 'Gemini', e); return null; }))
        .then(r => {
          if (r && ctx.__ytStats) ctx.__ytStats.geminiOk++;
          if (!r && ctx.__ytStats) { ctx.__ytStats.geminiFail++; ctx.__ytStats.fallback++; }
          return r;
        }));
    }
    const best = await firstAcceptable(racers, uniq);
    if (!best) return null; // 全失败原样透传，绝不回填残片
    uniqTr = best;
    const missing = uniq.map((c, i) => i).filter(i =>
      /[\uac00-\ud7a3]/.test(uniq[i]) && !/[\u4e00-\u9fff]/.test(uniqTr[i] || ''));
    if (missing.length > uniq.length * 0.2 && deadline - Date.now() > 3500) {
      const sub = missing.map(i => uniq[i]);
      const batches = []; let cur = [], len = 0;
      for (const c of sub) {
        if (len + c.length + 8 > 3000 && cur.length) { batches.push(cur); cur = []; len = 0; }
        cur.push(c); len += c.length + 8;
      }
      if (cur.length) batches.push(cur);
      const filled = await runBatches(ctx, batches, target, deadline,
        (b) => translateMachineBatch(ctx, b, target, deadline)).catch(() => null);
      if (filled) missing.forEach((idx, k) => { if (filled[k]) uniqTr[idx] = filled[k]; });
    }
    uniq.forEach((c, i) => { if (uniqTr[i] && /[\u4e00-\u9fff]/.test(uniqTr[i])) cache.set(c, uniqTr[i]); }); // 只缓存含中文的，防韩文污染
    if (cache.size > 5000) cache.clear();
  }
  return cues.map((c, i) => (!noCache && cache.get(c)) || uniqTr[seen.get('u:' + c)] || c);
}

// 跑完一批次流水线，返回与 uniq 等长的译文数组；全失败返回 null
async function runBatches(ctx, batches, target, deadline, fn) {
  const results = new Array(batches.length).fill(null);
  let next = 0, anyOk = false;
  async function worker() {
    while (next < batches.length) {
      if (Date.now() > deadline) return;
      const i = next++;
      const tr = await fn(batches[i]).catch(() => null);
      if (tr) { results[i] = tr; anyOk = true; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, batches.length) }, worker));
  // 失败批次拆半重试一次（走机翻），时间不够就放弃
  const failed = batches.map((b, i) => results[i] ? -1 : i).filter(i => i >= 0);
  if (failed.length && deadline - Date.now() > 3500) {
    let fi = 0;
    async function retryWorker() {
      while (fi < failed.length) {
        if (deadline - Date.now() < 2500) return;
        const i = failed[fi++];
        const b = batches[i], mid = Math.ceil(b.length / 2);
        const halves = [b.slice(0, mid), b.slice(mid)];
        const outs = await Promise.all(halves.map(h =>
          translateMachineBatch(ctx, h, target, deadline).catch(() => null)));
        if (outs[0] || outs[1]) {
          results[i] = [...(outs[0] || halves[0]), ...(outs[1] || halves[1])];
          anyOk = true;
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, failed.length) }, retryWorker));
  }
  if (!anyOk) return null;
  const out = [];
  batches.forEach((b, i) => out.push(...(results[i] || b)));
  return out;
}

// 谁先交出覆盖率>=80%的完整译文用谁；先交但覆盖太低的先放着，等另一条，
// 两条都交了选覆盖高的。绝不等慢的那条拖时间。
function firstAcceptable(promises, uniq) {
  const coverage = (tr) => tr
    ? tr.filter((t, i) => t && (t !== uniq[i] || /[\u4e00-\u9fff]/.test(t))).length / uniq.length
    : 0;
  return new Promise(res => {
    let left = promises.length, best = null, bestCov = 0, done = false;
    if (!left) return res(null);
    promises.forEach(p => Promise.resolve(p).then(v => {
      if (done) return;
      const cov = coverage(v);
      if (cov > bestCov) { best = v; bestCov = cov; }
      if (cov >= 0.8) { done = true; return res(v); }
      if (--left === 0) res(bestCov > 0 ? best : null);
    }, () => { if (!done && --left === 0) res(bestCov > 0 ? best : null); }));
  });
}

async function translateMachineBatch(ctx, batch, target, deadline) {
  const r = await translateClients5(ctx, batch, target, deadline)
    .catch(e => { noteErr(ctx, '机翻', e); return null; });
  if (r) return r;
  if ((deadline || Date.now() + 11000) - Date.now() < 2000) return null;
  return translateGoogleAlt(ctx, batch, target, deadline)
    .catch(e => { noteErr(ctx, '备用机翻', e); return null; });
}

function noteErr(ctx, where, e) {
  try {
    if (ctx.__ytStats) ctx.__ytStats.errors.push(where + ':' + ((e && e.message) || '无响应').slice(0, 40));
  } catch (x) {}
}

function numbered(batch) {
  return batch.map((t, i) => '[' + i + '] ' + t.replace(/\n/g, ' ')).join('\n');
}
function parseNumbered(text, batch) {
  const out = batch.slice();
  let hit = 0, lastIdx = -1;
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*(?:\[(\d+)[^\]]*\]|【(\d+)】)\s*(.*)$/);
    const idx = m ? +(m[1] !== undefined ? m[1] : m[2]) : -1;
    if (m && idx < batch.length) {
      if (m[3].trim()) { out[idx] = m[3].trim(); hit++; }
      lastIdx = idx;
    } else if (lastIdx >= 0 && line.trim() && out[lastIdx] !== batch[lastIdx]) {
      out[lastIdx] += ' ' + line.trim(); // 模型把一行折成两行时接回本行，不串行
    }
  }
  return hit > batch.length * 0.5 ? out : null;
}

async function translateClients5(ctx, batch, target, deadline) {
  const resp = await ctx.http.post(
    'https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=auto&tl=' + encodeURIComponent(target),
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'q=' + encodeURIComponent(numbered(batch)),
      timeout: Math.max(1000, Math.min(6500, (deadline || Date.now()+11000) - Date.now() - 500)),
    });
  if (!resp || resp.status !== 200) { noteErr(ctx, '机翻状态', new Error(String(resp && resp.status))); return null; }
  const data = await resp.json();
  const text = (data && data[0] && data[0][0]) || '';
  return text ? parseNumbered(text, batch) : null;
}

async function translateGoogleAlt(ctx, batch, target, deadline) {
  const resp = await ctx.http.post(
    'https://translate.google.com/translate_a/single?client=at&sl=auto&tl=' + encodeURIComponent(target) + '&dt=t',
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'q=' + encodeURIComponent(numbered(batch)),
      timeout: Math.max(1000, Math.min(6000, (deadline || Date.now()+11000) - Date.now() - 300)),
    });
  if (!resp || resp.status !== 200) { noteErr(ctx, '备用机翻状态', new Error(String(resp && resp.status))); return null; }
  const data = await resp.json();
  const text = (data[0] || []).map(x => x[0] || '').join('');
  return parseNumbered(text, batch);
}

async function translateGemini(ctx, batch, target, key, deadline) {
  // 现行免费模型链：首选失败（下线404/无免费层403/限流429）自动换下一个
  const envModel = ctx.env && ctx.env.GEMINI_MODEL && String(ctx.env.GEMINI_MODEL).trim();
  const models = envModel ? [envModel]
    : ['gemini-3.6-flash', 'gemini-flash-latest']; // 只试2个模型，绝不逐个拖时间
  const prompt = '你是专业字幕翻译，把下面带编号的外语字幕逐行翻译成简体中文。\n'
    + '背景：这是油管视频的自动识别字幕，原文可能有识别错字、碎句、口语省略，'
    + '请结合相邻行上下文理解真实意思，错字按上下文纠正后再译。\n'
    + '要求：\n'
    + '1. 每行是一条独立字幕、对应一个时间点，只译本行内容，绝不把相邻行合并或挪行；碎句就按碎句译，但语气要连贯。\n'
    + '2. 口语自然像真人说话，不要生硬直译，不要漏译、不要加戏、不要解释。\n'
    + '3. 人名、专名、称呼全程保持一致；数字、时间、金额照原样。\n'
    + '4. 韩语口语注意：하나하나 是「一个一个」不是「一一」，따뜻해 是「好暖和」，语气词和敬语按中文口语习惯处理。\n'
    + '5. 严格保持每行开头的 [编号] 不变，一行一条、每条只占一行，译文里不要出现原文残留。\n'
    + numbered(batch);
  for (const model of models) {
    for (let attempt = 0; attempt < 1; attempt++) {
      const remainMs = (deadline || Date.now() + 11000) - Date.now();
      if (remainMs < 2000) return null; // 与机翻竞速，不用留兜底时间
      const resp = await ctx.http.post(
        'https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent',
        {
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: {
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.2 },
          },
          timeout: Math.max(1500, Math.min(9000, remainMs - 800)),
        }).catch(() => null);
      if (!resp) { if (ctx.__ytStats) ctx.__ytStats.lastStatus = 0; return null; } // 超时不换模型再拖，立刻落回机翻
      if (ctx.__ytStats) ctx.__ytStats.lastStatus = resp.status;
      if (resp.status === 429) return null; // 限流不等待重试，立刻落回机翻
      if (resp.status !== 200) break; // 404下线/403无免费层等：换下一个模型
      const data = await resp.json().catch(() => null);
      const parts = data && data.candidates && data.candidates[0]
        && data.candidates[0].content && data.candidates[0].content.parts;
      const text = parts ? parts.map(p => p.text || '').join('') : '';
      const parsed = text ? parseNumbered(text, batch) : null;
      if (parsed) return parsed;
      break;
    }
  }
  return null;
}
