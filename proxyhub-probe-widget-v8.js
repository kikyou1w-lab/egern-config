// 香港探针小组件 — Egern generic 脚本
// 数据：优先 IPv4 镜像（香港机每5分钟推送 Komari 数据到 Vibe Hosting），
// 兜底 nip.io IPv6 直连入口。请求全部带 policy DIRECT，不走代理节点
// （代理出口多为 IPv4，解析不到纯 AAAA 的 nip.io 域名会加载失败）。
// 左卡：CPU/内存/硬盘/流量/到期/刷新时间；状态：数据 10 分钟内更新=在线绿，超时橙色停更。

export default async function(ctx) {
  const BASE = 'https://probe.2404-3881-011f-203a-0000-0000-0000-0001.nip.io:8443';
  const MIRROR = 'https://1bea48.thevibehosting.com/probe.json';
  const refreshAfter = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const BG = '#F2F2F7', CARD = '#FFFFFF', INK = '#1C1C1E';
  const GREEN = '#34C759', ORANGE = '#FF9500', RED = '#FF3B30';

  const header = (name, pillText, pillColor) => ({
    type: 'stack', direction: 'row', alignItems: 'center', gap: 8,
    children: [
      { type: 'stack', direction: 'row', padding: [8, 8], borderRadius: 6,
        backgroundColor: pillColor,
        children: [{ type: 'text', text: ' ', font: { size: 4 } }] },
      { type: 'text', text: name, font: { size: 16, weight: 'bold' },
        textColor: INK, maxLines: 1 },
      { type: 'spacer' },
      { type: 'stack', direction: 'row', alignItems: 'center',
        padding: [4, 12], borderRadius: 999, backgroundColor: CARD,
        children: [{ type: 'text', text: pillText,
          font: { size: 14, weight: 'bold' }, textColor: pillColor, maxLines: 1, minScale: 0.7 }] },
    ],
  });
  const line = (label, value) => ({
    type: 'stack', direction: 'row', alignItems: 'center',
    children: [
      { type: 'text', text: label, font: { size: 15, weight: 'semibold' },
        textColor: INK, maxLines: 1, minScale: 0.75 },
      { type: 'spacer' },
      { type: 'text', text: value, font: { size: 15, weight: 'semibold' },
        textColor: INK, maxLines: 1, minScale: 0.75 },
    ],
  });
  const card = (lines) => ({
    type: 'stack', direction: 'column', flex: 1, gap: 6,
    padding: [12, 14], borderRadius: 18, backgroundColor: CARD,
    children: lines,
  });
  const CACHE_KEY = 'proxyhub_probe_cache_v1';
  const fail = (msg) => {
    let c = null;
    try { c = ctx.storage.getJSON(CACHE_KEY); } catch (_) {}
    const reason = String(msg || '网络不通').slice(0, 40);
    const lines = c && Array.isArray(c.lines) && c.lines.length
      ? c.lines.map(x => line(x[0], x[1]))
      : [line('状态', '暂无缓存数据')];
    lines.push(line('加载失败', reason));
    lines.push(line('提示', '10分钟后自动重试'));
    return { type: 'widget', url: BASE, backgroundColor: BG, padding: 12, gap: 8, refreshAfter,
      children: [header('香港探针', '● 加载失败', ORANGE), card(lines)] };
  };
  const gb = (n) => (n / 1073741824).toFixed(n >= 107374182400 ? 0 : 1) + 'G';
  const pct = (used, total) => total ? Math.round(used / total * 100) + '%' : '-';

  let node, rec;
  const getJSON = async (url, options) => {
    const r = await ctx.http.get(url, options);
    if (r && r.status && r.status >= 400) throw new Error('HTTP ' + r.status);
    return await r.json();
  };
  const errs = [];
  const tryMirror = async (options, label) => {
    const j = await getJSON(MIRROR + '?t=' + Date.now(), options);
    const n = j && j.nodes && (j.nodes.data || [])[0];
    const rc = j && j.recent && (j.recent.data || [])[0];
    if (!n || !rc) throw new Error(label + '无数据');
    return [n, rc];
  };
  const tryDirect = async () => {
    const j1 = await getJSON(BASE + '/api/nodes', { policy: 'DIRECT', timeout: 6000 });
    const n = (j1.data || [])[0];
    if (!n) throw new Error('直连无节点');
    const j2 = await getJSON(BASE + '/api/recent/' + n.uuid, { policy: 'DIRECT', timeout: 6000 });
    const rc = (j2.data || [])[0];
    if (!rc) throw new Error('直连无实时数据');
    return [n, rc];
  };
  const attempts = [
    ['镜像直连', () => tryMirror({ policy: 'DIRECT', timeout: 6000 }, '镜像')],
    ['镜像默认', () => tryMirror({ timeout: 6000 }, '镜像')],
    ['IPv6直连', tryDirect],
  ];
  for (const [label, fn] of attempts) {
    try { [node, rec] = await fn(); break; }
    catch (e) { errs.push(label + ':' + String((e && e.message) || e).slice(0, 18)); }
  }
  if (!node || !rec) return fail(errs.join(' '));

  const updMs = Date.parse(rec.updated_at || '');
  const stale = !isFinite(updMs) || (Date.now() - updMs > 10 * 60 * 1000);
  const upd = isFinite(updMs)
    ? new Date(updMs + 8 * 3600 * 1000).toISOString().slice(5, 16).replace('T', ' ')
    : '-';
  const exp = node.expired_at ? node.expired_at.slice(0, 10) : '-';
  const traffic = (rec.network.totalUp || 0) + (rec.network.totalDown || 0);
  const limit = node.traffic_limit || 0;
  const upDays = Math.floor((rec.uptime || 0) / 86400);
  const pill = stale ? '● 数据停更' : '● 在线';
  const pillColor = stale ? ORANGE : GREEN;
  const head = header('香港探针', pill, pillColor);
  const base = { type: 'widget', url: BASE, backgroundColor: BG, refreshAfter };
  const lines = [
    line('CPU', (rec.cpu.usage || 0).toFixed(1) + '% · 内存 ' + pct(rec.ram.used, rec.ram.total)),
    line('硬盘', gb(rec.disk.used) + ' / ' + gb(rec.disk.total) + ' · ' + pct(rec.disk.used, rec.disk.total)),
    line('流量', gb(traffic) + (limit ? ' / ' + gb(limit) : '')),
    line('运行', upDays + ' 天 · 到期 ' + exp),
    line('刷新时间', upd + ' · 每10分钟刷新'),
  ];

  try { ctx.storage.setJSON(CACHE_KEY, { at: Date.now(),
    lines: [['CPU', (rec.cpu.usage || 0).toFixed(1) + '% · 内存 ' + pct(rec.ram.used, rec.ram.total)],
      ['硬盘', gb(rec.disk.used) + ' / ' + gb(rec.disk.total)],
      ['流量', gb(traffic) + (limit ? ' / ' + gb(limit) : '')],
      ['上次数据', upd]] }); } catch (_) {}
  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', url: BASE, refreshAfter, children: [{
      type: 'text', text: stale ? '停更' : '在线', font: { size: 'title3', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', url: BASE, refreshAfter, children: [{
      type: 'text',
      text: '香港探针 ' + (stale ? '数据停更' : '在线') + ' · CPU ' +
        (rec.cpu.usage || 0).toFixed(1) + '% · 流量 ' + gb(traffic),
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  if (ctx.widgetFamily === 'systemSmall') {
    return { ...base, padding: 12, gap: 8, children: [head, card(lines.slice(0, 3))] };
  }
  return { ...base, padding: 12, gap: 8, children: [head, card(lines)] };
}
