// 油管字幕翻简体中文 — Egern 脚本 v4（请求+响应双脚本共用本文件）
// 实测根因：给 timedtext 加 tlang=zh-Hans 走油管官方翻译，服务器对机房/共享节点 IP
// 直接回 429，油管 App 就报「载入字幕时发生错误」（原字幕不带 tlang 是 200）。
// v4 改法：
//  1) 请求脚本：剥掉 URL 里的 tlang / subtype 参数，永远拿原字幕轨，不触发 429；
//     也顺带化解与 DualSubs 等模块同时开时的参数冲突。
//  2) 响应脚本：本地把整轨字幕翻成中文。翻译走 clients5.google.com 免费端点
//     （实测不被限流；translate.googleapis.com 那个端点实测频繁 429，只作备用）。
//     大批次（约2600字）POST、6路并行，662条韩语字幕实测约10秒翻完。
//  3) 缺行/某批失败只保留该条原文，绝不整轨报废；任何异常原样交回原字幕。
//  4) 上游若已回 429/错误页（比如别的模块加了 tlang），自动去掉参数重新拉原字幕再翻。
// 可选：模块设置填 GEMINI_API_KEY 走 Gemini（更自然），失败自动落回免费端点。
// 钥匙只从模块环境变量读，绝不写死在脚本里。

export default async function (ctx) {
  const url = (ctx.request && ctx.request.url) || '';
  if (!url.includes('/api/timedtext')) return;

  // ---- 请求脚本（还没有响应）：剥掉 tlang/subtype，拿原轨 ----
  if (!ctx.response) {
    const clean = stripParams(url);
    return clean !== url ? { url: clean } : undefined;
  }

  // ---- 响应脚本 ----
  let original = null;
  let status = ctx.response.status || 200;
  const passthrough = () => {
    if (original === null) return; // 还没读 body，空返回=透传
    try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (e) {}
    return { status, headers: ctx.response.headers, body: original };
  };

  try {
    const langMatches = [...url.matchAll(/[?&]lang=([^&#]+)/g)];
    const lang = langMatches.length ? langMatches[langMatches.length - 1][1] : '';
    if (/^zh([_-]|$)/i.test(decodeURIComponent(lang))) return; // 本来中文轨不动

    let body = await ctx.response.text();
    original = body;

    // 上游报错（429 等）或回的是错误页：去掉 tlang/subtype 重新拉原字幕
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

    let cues = [];
    let rebuild = null;

    if (fmt === 'json3' || body.trimStart().startsWith('{')) {
      const data = JSON.parse(body);
      const events = data.events || [];
      const idx = [];
      events.forEach((e, i) => {
        if (!e.segs) return;
        const t = e.segs.map(s => s.utf8 || '').join('').replace(/\s+/g, ' ').trim();
        if (t) { idx.push(i); cues.push(t); }
      });
      rebuild = (tr) => {
        idx.forEach((ei, k) => { events[ei].segs = [{ utf8: tr[k] }]; });
        return JSON.stringify(data);
      };
    } else if (body.includes('WEBVTT')) {
      const lines = body.split('\n');
      const pos = [];
      let inCue = false;
      lines.forEach((ln, i) => {
        if (ln.includes('-->')) { inCue = true; return; }
        if (inCue && ln.trim() === '') { inCue = false; return; }
        if (inCue && ln.trim()) { pos.push(i); cues.push(ln.replace(/<[^>]+>/g, '').trim()); }
      });
      rebuild = (tr) => {
        pos.forEach((li, k) => { lines[li] = tr[k]; });
        return lines.join('\n');
      };
    } else {
      const re = /<(p|text)\b([^>]*)>([\s\S]*?)<\/\1>/g;
      const parts = [];
      let m, last = 0;
      while ((m = re.exec(body)) !== null) {
        const inner = m[3].replace(/<[^>]+>/g, '');
        const t = decodeXml(inner).replace(/\s+/g, ' ').trim();
        parts.push({ head: body.slice(last, m.index), tag: m[1], attrs: m[2], text: t });
        if (t) cues.push(t);
        last = m.index + m[0].length;
      }
      if (!parts.length) return passthrough();
      const tail = body.slice(last);
      rebuild = (tr) => {
        let k = 0, out = '';
        for (const p of parts) {
          out += p.head;
          const txt = p.text ? tr[k++] : '';
          out += '<' + p.tag + p.attrs + '>' + encodeXml(txt) + '</' + p.tag + '>';
        }
        return out + tail;
      };
    }

    if (!cues.length) return passthrough();
    const joined = cues.join('');
    const han = (joined.match(/[\u4e00-\u9fff]/g) || []).length;
    if (han > joined.length * 0.3) return passthrough(); // 已经大半中文

    const translated = await Promise.race([
      translateAll(ctx, cues, target),
      new Promise(r => setTimeout(() => r(null), 22000)), // 硬上限：超时交回原文，绝不拖死字幕加载
    ]);
    if (!translated) return passthrough();

    try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (e) {}
    return { status: 200, headers: ctx.response.headers, body: rebuild(translated) };
  } catch (e) {
    return passthrough();
  }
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
  const batches = [];
  let cur = [], len = 0;
  for (const c of cues) {
    if (len + c.length > 2600 && cur.length) { batches.push(cur); cur = []; len = 0; }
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
  await Promise.all(Array.from({ length: Math.min(6, batches.length) }, worker));
  if (!anyOk) return null;
  const out = [];
  batches.forEach((b, i) => out.push(...(results[i] || b)));
  return out;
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
// 部分缺行也接受：缺的那条保留原文，不整批报废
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
  const prompt = '把下面带编号的字幕逐行翻译成简体中文，口语自然、不要生硬。'
    + '严格保持每行开头的 [编号] 不变，一行一条，不要加任何解释。\n' + numbered(batch);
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
