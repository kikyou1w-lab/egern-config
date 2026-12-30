// 腾讯视频净化 · Egern 运行器
// 原脚本: ZenmoFeiShi/Qx 的 Txvideoad.js (Quantumult X 风格 $request/$response/$done,
// bodyBytes 二进制改写), 运行时从原仓库拉取原样执行, 本文件只做环境垫片:
// QX 全局 -> Egern ctx (request/response arrayBuffer)。
// 功能与原资源一致: 去开屏广告、播放前广告、底部多余 tab 栏、我的页面美化、
// 我的界面顶部广告。两条 host reject 在模块 yaml 的 rules 里。
// 与腾讯视频签到模块不冲突: 本模块只碰 i.video.qq.com / iacc.qq.com /
// config.ab.qq.com / rdelivery.qq.com, 签到走 pbaccess/vip 域名。
const SRC_URL = 'https://raw.githubusercontent.com/ZenmoFeiShi/Qx/refs/heads/main/Txvideoad.js';
const CACHE_KEY = 'txvideo_ad_code_v1';
const CACHE_AT_KEY = 'txvideo_ad_code_at_v1';
const CACHE_TTL = 24 * 3600 * 1000;

async function loadCode(ctx) {
  let cached = '', at = 0;
  try { cached = ctx.storage.get(CACHE_KEY) || ''; } catch (e) {}
  try { at = parseInt(ctx.storage.get(CACHE_AT_KEY) || '0', 10) || 0; } catch (e) {}
  if (cached && cached.length > 1000 && Date.now() - at < CACHE_TTL) return cached;
  try {
    const resp = await ctx.http.get(SRC_URL, { timeout: 15000, redirect: 'follow' });
    const code = await resp.text();
    if (code && code.length > 1000) {
      try { ctx.storage.set(CACHE_KEY, code); ctx.storage.set(CACHE_AT_KEY, String(Date.now())); } catch (e) {}
      return code;
    }
  } catch (e) { console.log('[txvideo-ad] 拉取原脚本失败 ' + ((e && e.message) || e)); }
  return cached || '';
}

function hdrs(h) {
  const o = {};
  try { if (h && h.forEach) h.forEach((v, k) => { o[k] = v; }); } catch (e) {}
  try { Object.keys(h || {}).forEach(k => { if (typeof h[k] === 'string') o[k] = h[k]; }); } catch (e) {}
  Object.keys(o).forEach(k => { const lk = k.toLowerCase(); if (!(lk in o)) o[lk] = o[k]; });
  return o;
}

export default async function (ctx) {
  const isResp = !!ctx.response;
  let reqBytes = null, respBytes = null;
  try { if (ctx.request) reqBytes = await ctx.request.arrayBuffer(); } catch (e) {}
  try { if (ctx.response) respBytes = await ctx.response.arrayBuffer(); } catch (e) {}

  const code = await loadCode(ctx);
  if (!code) return undefined; // 拉不到原脚本就原样放行, 不挡正常请求

  const dec = b => { try { return new TextDecoder('utf-8', { fatal: false }).decode(b); } catch (e) { return ''; } };
  const G = globalThis;
  G.$request = {
    url: String((ctx.request && ctx.request.url) || ''),
    method: (ctx.request && ctx.request.method) || 'GET',
    headers: hdrs(ctx.request && ctx.request.headers),
    body: reqBytes ? dec(reqBytes) : '',
    bodyBytes: reqBytes || undefined
  };
  if (isResp) {
    G.$response = {
      status: ctx.response.status,
      headers: hdrs(ctx.response.headers),
      body: respBytes ? dec(respBytes) : '',
      bodyBytes: respBytes || undefined
    };
  } else {
    delete G.$response;
  }

  let doneVal = null, resolveDone;
  const donePromise = new Promise(r => { resolveDone = r; });
  G.$done = v => { doneVal = v || {}; resolveDone(doneVal); };
  let timer;
  const timeoutPromise = new Promise(r => { timer = setTimeout(() => r(null), 25000); });
  try { (0, eval)(code); } catch (e) {
    console.log('[txvideo-ad] 原脚本异常 ' + ((e && e.message) || e));
    clearTimeout(timer);
    return undefined;
  }
  const v = await Promise.race([donePromise, timeoutPromise]);
  clearTimeout(timer);
  if (!v) return undefined; // 超时原样放行

  const outBody = v.bodyBytes != null ? v.bodyBytes : (v.body != null ? v.body : null);
  if (outBody == null) return undefined; // 原脚本没改, 原样放行
  const body = outBody instanceof ArrayBuffer ? new Uint8Array(outBody) : outBody;
  if (isResp) {
    const headers = ctx.response.headers;
    try { headers.delete('content-length'); headers.delete('content-encoding'); } catch (e) {}
    return { status: ctx.response.status || 200, headers, body };
  }
  return { body };
}
