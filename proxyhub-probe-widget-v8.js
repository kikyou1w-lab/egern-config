// ProxyHub 探针小组件 — Egern generic 脚本（截图风格：浅灰底+白卡+彩色格子）
// 数据：每天自动更新任务写进公开仓库 kikyou1w-lab/egern-config 的 proxyhub-probe.json，
// 小组件从 raw.githubusercontent 拉（只有请求数/播放数等数字，没有账号密码）。
// 左卡占满（右边格子已去掉）：24h请求/域名请求/新域名/今日播放/刷新时间；
// 原行恢复并标注：域名一 xing8.kdns.fr（请求数照旧），域名二 kikyou.loc.cc 单独一行；
// 余额小组件的域名 xing.xwx.me（到期永久）口径不变，不在此显示以免混淆。
// 状态胶囊：数据超过24小时未更新显示橙色「● 数据停更于MM-DD」不显示正常；
// 数据新鲜时错误0「● 正常」绿，有错误红。刷新时间带日期。数据源不变。

export default async function(ctx) {
  const API = 'https://raw.githubusercontent.com/kikyou1w-lab/egern-config/main/proxyhub-probe.json';
  const refreshAfter = new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString();
  const PANEL_URL = 'https://xing8.kdns.fr';
  const NEW_DOMAIN = 'kikyou.loc.cc';

  // 截图风格：浅灰底 + 白色大圆角卡片 + 5x7 彩色格子
  const BG = '#F2F2F7';
  const CARD = '#FFFFFF';
  const INK = '#1C1C1E';
  const GREEN = '#34C759';
  const GRAY_CELL = '#D9D9DE';
  const cellColor = (i, total) => {
    const stops = [[0,'#7ED491'],[0.3,'#34C759'],[0.55,'#FFCC02'],[0.75,'#FF9500'],[1,'#FF3B30']];
    const t = total <= 1 ? 0 : i / (total - 1);
    for (let s = 0; s < stops.length - 1; s++) {
      const [t0,c0] = stops[s], [t1,c1] = stops[s+1];
      if (t <= t1) {
        const f = (t - t0) / (t1 - t0);
        const mix = (a,b) => Math.round(a + (b-a)*f);
        const p = (c) => [1,3,5].map(k => parseInt(c.slice(k,k+2),16));
        const [r,g,b] = p(c0).map((v,j) => mix(v, p(c1)[j]));
        return '#' + [r,g,b].map(v => v.toString(16).padStart(2,'0')).join('').toUpperCase();
      }
    }
    return '#FF3B30';
  };
  // 5 行 x 7 列格子，ratio 比例亮格（绿->黄->橙->红），其余灰色
  const grid = (ratio) => {
    const total = 35;
    const lit = Math.max(0, Math.min(total, Math.round(ratio * total)));
    const rows = [];
    for (let r = 0; r < 5; r++) {
      const cells = [];
      for (let c = 0; c < 7; c++) {
        const i = r * 7 + c;
        cells.push({
          type: 'stack', direction: 'row', width: 13, height: 13, flex: 0,
          borderRadius: 4,
          backgroundColor: i < lit ? cellColor(i, total) : GRAY_CELL,
          children: [],
        });
      }
      rows.push({ type: 'stack', direction: 'row', gap: 5, height: 13, flex: 0, alignItems: 'center', children: cells });
    }
    return { type: 'stack', direction: 'column', gap: 5, flex: 0, alignItems: 'center', children: rows };
  };
  const header = (name, pillText, pillColor) => ({
    type: 'stack', direction: 'row', alignItems: 'center', gap: 8,
    children: [
      { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5,
        backgroundColor: pillColor, children: [{ type: 'spacer' }] },
      { type: 'text', text: name, font: { size: 16, weight: 'bold' },
        textColor: INK, maxLines: 1 },
      { type: 'spacer' },
      { type: 'stack', direction: 'row', alignItems: 'center',
        padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: CARD,
        children: [{ type: 'text', text: pillText,
          font: { size: 13, weight: 'bold' }, textColor: pillColor, maxLines: 1, minScale: 0.7 }] },
    ],
  });
  const line = (label, value) => ({
    type: 'text', text: label + '：' + value,
    font: { size: 14, weight: 'semibold' }, textColor: INK,
    textAlign: 'left', maxLines: 1, minScale: 0.8,
  });
  const leftCard = (lines) => ({
    type: 'stack', direction: 'column', flex: 1, gap: 6, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: CARD,
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 },
    children: lines,
  });
  const rightCard = (ratio) => ({
    type: 'stack', direction: 'column', flex: 1, alignItems: 'center',
    padding: [14, 12, 14, 12], borderRadius: 20, backgroundColor: CARD, justifyContent: 'center',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 },
    children: [grid(ratio)],
  });

  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fail = (msg) => ({
    type: 'widget', backgroundColor: BG, padding: 16,
    children: [{ type: 'text', text: msg || '探针加载失败',
      font: { size: 'headline', weight: 'semibold' }, textColor: '#FF3B30' }],
  });

  let d;
  try {
    const resp = await ctx.http.get(API);
    d = await resp.json();
  } catch (e) { return fail('探针加载失败'); }
  if (!d || typeof d.worker_requests_24h !== 'number') return fail('探针加载失败');

  const req = d.worker_requests_24h;
  const err = d.worker_errors_24h || 0;
  const zoneReq = d.zone_requests_24h || 0;
  const plays = d.plays_today || {};
  const updated = d.updated_at || '';
  const updTime = updated.length >= 16 ? updated.slice(5, 16) : updated;
  const ok = err === 0;
  // 数据停更判定: updated_at 形如 '2026-12-26 09:40'(本地时间), 超24小时或解析不了算停更
  const updMs = updated ? Date.parse(updated.replace(' ', 'T') + (updated.length === 16 ? ':00' : '')) : NaN;
  const stale = !isFinite(updMs) || (Date.now() - updMs > 24 * 60 * 60 * 1000);
  const staleText = '数据停更于' + (updated.length >= 10 ? updated.slice(5, 10) : '未知日期');
  const ORANGE = '#FF9500';

  const base = { type: 'widget', url: PANEL_URL, backgroundColor: BG,
    refreshAfter: refreshAfter };
  const head = header('ProxyHub 探针',
    stale ? '● ' + staleText : (ok ? '● 正常' : '● 错误 ' + err),
    stale ? ORANGE : (ok ? GREEN : '#FF3B30'));
  const cards = {
    type: 'stack', direction: 'row', gap: 8, alignItems: 'center',
    children: [
      leftCard([
        line('24h请求', fmt(req) + ' · 错误 ' + err),
        line('域名一', 'xing8.kdns.fr · 请求 ' + fmt(zoneReq)),
        line('域名二', NEW_DOMAIN),
        line('今日播放', '守候' + (plays.shouhou || 0) + '·折纸' +
          (plays.zhezhi || 0) + '·步兵' + (plays.bubing || 0)),
        line('刷新时间', updTime || '-'),
      ]),
    ],
  };

  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', url: PANEL_URL, children: [{
      type: 'text', text: fmt(req), font: { size: 'title3', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', url: PANEL_URL, children: [{
      type: 'text',
      text: 'CF探针 请求 ' + fmt(req) + ' · ' + (stale ? staleText : (ok ? '正常' : '错误 ' + err)),
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  if (ctx.widgetFamily === 'systemSmall') {
    return { ...base, padding: 12, gap: 8, children: [
      head,
      leftCard([
        line('24h请求', fmt(req)),
        line('错误数', String(err)),
        line('域名一', 'xing8.kdns.fr'),
        line('域名二', NEW_DOMAIN),
      ]),
    ] };
  }
  if (ctx.widgetFamily === 'systemLarge' || ctx.widgetFamily === 'systemExtraLarge') {
    return { ...base, padding: 14, gap: 10, children: [
      head, cards,
      leftCard([
        line('今日播放', '守候 ' + (plays.shouhou || 0) + ' · 折纸 ' +
          (plays.zhezhi || 0) + ' · 步兵 ' + (plays.bubing || 0)),
        line('免费额度', '10万/天，已用 ' + (req / 1000).toFixed(1) + '%'),
      ]),
    ] };
  }
  return { ...base, padding: 10, gap: 8, children: [head, cards] };
}
