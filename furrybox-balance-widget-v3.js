// FurryBox 余额小组件 — Egern generic 脚本（截图风格：浅灰底+白卡+彩色格子）
// 数据：每天凌晨签到任务更新后写进公开仓库 kikyou1w-lab/egern-config 的 furrybox-balance.json，
// 小组件从 raw.githubusercontent 拉（只有余额/域名/到期信息，没有账号密码）。
// 左卡：当前余额/域名/到期时间/刷新时间；右卡格子按余额占100比例亮格；
// 状态胶囊：余额充足绿「● 充足」，偏低变橙/红。字号不缩小。

export default async function(ctx) {
  const API = 'https://raw.githubusercontent.com/kikyou1w-lab/egern-config/main/furrybox-balance.json';
  const refreshAfter = new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString();
  const WALLET_URL = 'https://my.furry.box/wallet';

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
        backgroundColor: GREEN, children: [{ type: 'spacer' }] },
      { type: 'text', text: name, font: { size: 16, weight: 'bold' },
        textColor: INK, maxLines: 1 },
      { type: 'spacer' },
      { type: 'stack', direction: 'row', alignItems: 'center',
        padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: CARD,
        children: [{ type: 'text', text: pillText,
          font: { size: 13, weight: 'bold' }, textColor: pillColor, maxLines: 1 }] },
    ],
  });
  const line = (label, value) => ({
    type: 'text', text: label + '：' + value,
    font: { size: 14, weight: 'semibold' }, textColor: INK,
    textAlign: 'left', maxLines: 1, minScale: 0.8,
  });
  const leftCard = (lines) => ({
    type: 'stack', direction: 'column', flex: 1.2, gap: 6, alignItems: 'start',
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

  const fail = (msg) => ({
    type: 'widget', backgroundColor: BG, padding: 16,
    children: [{ type: 'text', text: msg || '余额加载失败',
      font: { size: 'headline', weight: 'semibold' }, textColor: '#FF3B30' }],
  });

  let d;
  try {
    const resp = await ctx.http.get(API);
    d = await resp.json();
  } catch (e) { return fail('余额加载失败'); }
  if (!d || typeof d.balance !== 'number') return fail('余额加载失败');

  const balance = d.balance;
  const date = d.date || '';
  const domain = d.domain || 'xing.xwx.me';
  const expires = d.domain_expires || '';
  const updatedAt = d.updated_at || '';
  const shortDate = date.length >= 10 ? date.slice(5) : date;
  const shortTime = updatedAt.length >= 16 ? updatedAt.slice(11, 16) : '';
  const pill = balance >= 20 ? ['● 充足', GREEN]
    : balance >= 10 ? ['● 偏低', '#FF9500'] : ['● 不足', '#FF3B30'];

  const base = { type: 'widget', url: WALLET_URL, backgroundColor: BG,
    refreshAfter: refreshAfter };
  const head = header('FurryBox 余额', pill[0], pill[1]);
  const cards = {
    type: 'stack', direction: 'row', gap: 8, alignItems: 'center',
    children: [
      leftCard([
        line('当前余额', balance + ' boxes'),
        line('域名', domain),
        line('到期时间', expires || '未知'),
        line('刷新时间', shortTime || shortDate || '-'),
      ]),
      rightCard(balance / 100),
    ],
  };

  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', url: WALLET_URL, children: [{
      type: 'text', text: String(balance),
      font: { size: 'title2', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular') {
    return { type: 'widget', url: WALLET_URL, children: [{
      type: 'text', text: 'FurryBox ' + balance + ' boxes',
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', url: WALLET_URL, children: [{
      type: 'text', text: 'FurryBox ' + balance,
      font: { size: 'body', weight: 'medium' } }] };
  }
  if (ctx.widgetFamily === 'systemSmall') {
    return { ...base, padding: 12, gap: 8, children: [
      head,
      leftCard([
        line('当前余额', balance + ' boxes'),
        line('到期时间', expires || '未知'),
        line('刷新时间', shortTime || shortDate || '-'),
      ]),
    ] };
  }
  if (ctx.widgetFamily === 'systemLarge' || ctx.widgetFamily === 'systemExtraLarge') {
    return { ...base, padding: 14, gap: 10, children: [
      head, cards,
      leftCard([
        line('每日签到', '+5 boxes'),
        line('更新日期', shortDate + (shortTime ? ' ' + shortTime : '')),
      ]),
    ] };
  }
  return { ...base, padding: 10, gap: 8, children: [head, cards] };
}
