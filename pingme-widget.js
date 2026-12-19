// PingMe 今日奖励小组件 — Egern generic 脚本
// 数据来自 pingme-egern.js 每次签到/视频跑完写入的 storage（pingme_egern_daily_v1），
// 同一天多次跑累计，跨天自动重置。没数据时显示等首次运行。

export default async function (ctx) {
  const PM_DAILY = 'pingme_egern_daily_v1';
  const refreshAfter = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const BG = '#F2F2F7';
  const CARD = '#FFFFFF';
  const INK = '#1C1C1E';
  const GREEN = '#34C759';
  const GRAY = '#8E8E93';

  let d = null;
  try { d = ctx.storage.getJSON(PM_DAILY); } catch (_) {}

  const today = (() => {
    const t = new Date();
    const z = n => String(n).padStart(2, '0');
    return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
  })();
  const isToday = d && d.date === today;
  const fmt = n => {
    const v = Number(n) || 0;
    return (Math.round(v * 10000) / 10000).toString();
  };

  const head = {
    type: 'stack', direction: 'row', alignItems: 'center', gap: 8,
    children: [
      { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5,
        backgroundColor: GREEN, children: [{ type: 'spacer' }] },
      { type: 'text', text: 'PingMe', font: { size: 16, weight: 'bold' },
        textColor: INK, maxLines: 1 },
      { type: 'spacer' },
      { type: 'text', text: isToday ? '今日' : (d ? d.date.slice(5) : ''),
        font: { size: 13, weight: 'semibold' }, textColor: GRAY, maxLines: 1 },
    ],
  };
  const line = (label, value) => ({
    type: 'text', text: label + '：' + value,
    font: { size: 14, weight: 'semibold' }, textColor: INK,
    textAlign: 'left', maxLines: 1, minScale: 0.8,
  });
  const card = lines => ({
    type: 'stack', direction: 'column', gap: 6, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: CARD,
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 },
    children: lines,
  });

  if (!d) {
    const empty = card([
      line('今日奖励', '等首次运行'),
      { type: 'text', text: '手动跑一次签到或等定时',
        font: { size: 13 }, textColor: GRAY, maxLines: 1, minScale: 0.8 },
    ]);
    if (ctx.widgetFamily === 'accessoryCircular') {
      return { type: 'widget', children: [{ type: 'text', text: 'PingMe',
        font: { size: 'caption1', weight: 'bold' } }] };
    }
    if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
      return { type: 'widget', children: [{ type: 'text', text: 'PingMe 等首次运行',
        font: { size: 'headline', weight: 'semibold' } }] };
    }
    return { type: 'widget', backgroundColor: BG, refreshAfter,
      padding: 12, gap: 8, children: [head, empty] };
  }

  const total = fmt(d.total);
  const updated = d.updatedAt ? d.updatedAt.slice(11, 16) : '-';
  const lines = [
    line('今日奖励', '+' + total + ' Coins'),
    line('签到/视频', fmt(d.checkin) + ' / ' + fmt(d.video)),
    line('余额', (d.balance === null || d.balance === undefined ? '-' : fmt(d.balance)) + ' Coins'),
    line('更新时间', (isToday ? '' : d.date.slice(5) + ' ') + updated),
  ];

  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', children: [{ type: 'text', text: '+' + total,
      font: { size: 'title2', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular') {
    return { type: 'widget', children: [{ type: 'text',
      text: 'PingMe 今日 +' + total + ' Coins',
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', children: [{ type: 'text',
      text: 'PingMe +' + total, font: { size: 'body', weight: 'medium' } }] };
  }
  if (ctx.widgetFamily === 'systemSmall') {
    return { type: 'widget', backgroundColor: BG, refreshAfter,
      padding: 12, gap: 8, children: [head, card(lines.slice(0, 3))] };
  }
  return { type: 'widget', backgroundColor: BG, refreshAfter,
    padding: 12, gap: 8, children: [head, card(lines)] };
}
