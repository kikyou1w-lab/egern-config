// 油管字幕自动翻译成简体中文 — Egern http_response 脚本
// 拦截 www.youtube.com/api/timedtext，把每条字幕翻成中文，时间轴原样不动。
// 翻译顺序：填了 GEMINI_API_KEY 就用 Gemini（更自然）；没填用谷歌翻译免费端点（免钥匙）。
// 任何一步失败都原样返回原字幕，不会把字幕弄没。
// 钥匙只从模块环境变量读，绝不写死在脚本里。

export default async function (ctx) {
  let original = null;
  const passthrough = () => {
    if (original === null) return; // 还没读 body，空返回=透传（文档写法）
    // body 已被 text() 消费一次，空返回会把字幕弄没，必须原样交回
    try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (e) {}
    return { headers: ctx.response.headers, body: original };
  };
  try {
    const url = (ctx.request && ctx.request.url) || '';
    const lang = (url.match(/[?&]lang=([^&]+)/) || [])[1] || '';
    // 本来就是中文字幕轨，不动
    if (/^zh/i.test(decodeURIComponent(lang))) return;

    const body = await ctx.response.text();
    original = body;
    if (!body || body.length < 10) return passthrough();

    const fmt = ((url.match(/[?&]fmt=([^&]+)/) || [])[1] || '').toLowerCase();
    const target = (ctx.env && ctx.env.TARGET_LANG) || 'zh-CN';

    // ---- 抽出每条字幕文本 ----
    let cues = [];      // {text}
    let rebuild = null; // (translated[]) => newBody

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
        idx.forEach((ei, k) => {
          const e = events[ei];
          e.segs = [{ utf8: tr[k] }];
        });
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
      // srv3 / XML：<p t=".." d=".."><s>文本</s>...</p> 或 <text start dur>文本</text>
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
    // 已经大半是中文就不翻
    const joined = cues.join('');
    const han = (joined.match(/[\u4e00-\u9fff]/g) || []).length;
    if (han > joined.length * 0.3) return passthrough();

    const translated = await translateAll(ctx, cues, target);
    if (!translated || translated.length !== cues.length) return passthrough();

    try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (e) {}
    return { headers: ctx.response.headers, body: rebuild(translated) };
  } catch (e) {
    return passthrough(); // 出错原样交回原字幕
  }
}

function decodeXml(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
          .replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
}
function encodeXml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// 分批并行翻译：每批约 700 字，8 路并行；某批失败只保留该批原文，不整轨报废
async function translateAll(ctx, cues, target) {
  const batches = [];
  let cur = [], len = 0;
  for (const c of cues) {
    if (len + c.length > 700 && cur.length) { batches.push(cur); cur = []; len = 0; }
    cur.push(c); len += c.length + 8;
  }
  if (cur.length) batches.push(cur);

  const deadline = Date.now() + 18000; // 总耗时上限，超时交回原文不拖死字幕加载
  const results = new Array(batches.length).fill(null);
  let next = 0, anyOk = false;
  async function worker() {
    while (next < batches.length) {
      if (Date.now() > deadline) return;
      const i = next++;
      const tr = await translateBatch(ctx, batches[i], target).catch(() => null);
      if (tr && tr.length === batches[i].length) { results[i] = tr; anyOk = true; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, batches.length) }, worker));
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
    // Gemini 失败落回免费端点
  }
  return translateGoogle(ctx, batch, target);
}

function numbered(batch) {
  return batch.map((t, i) => '[' + i + '] ' + t.replace(/\n/g, ' ')).join('\n');
}
function parseNumbered(text, n) {
  const out = new Array(n).fill(null);
  for (const line of String(text).split('\n')) {
    const m = line.match(/^\s*\[(\d+)\]\s*(.*)$/);
    if (m && +m[1] < n) out[+m[1]] = m[2].trim();
  }
  return out.every(v => v !== null && v !== '') ? out : null;
}

async function translateGoogle(ctx, batch, target) {
  const q = encodeURIComponent(numbered(batch));
  const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl='
    + encodeURIComponent(target) + '&dt=t&q=' + q;
  const resp = await ctx.http.get(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    timeout: 8000,
  });
  if (!resp || resp.status !== 200) return null;
  const data = await resp.json();
  const text = (data[0] || []).map(x => x[0] || '').join('');
  return parseNumbered(text, batch.length);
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
      timeout: 12000,
    });
  if (!resp || resp.status !== 200) return null;
  const data = await resp.json();
  const text = (((data.candidates || [])[0] || {}).content || {}).parts
    ? data.candidates[0].content.parts.map(p => p.text || '').join('') : '';
  return parseNumbered(text, batch.length);
}
