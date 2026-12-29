// PingMe今日奖励小组件（small）— Egern generic 脚本，每小时刷新
// 数据来自 pingme-egern.js 写入的 storage（pingme_egern_daily_v1）；今日获得最显眼，跨天显示今日未签+最近一次获得。
export default async function (ctx) {
  const KEY = 'pingme_egern_daily_v1';
  const refreshAfter = new Date(Date.now() + 3600 * 1000).toISOString();
  let d = null; try { d = ctx.storage.getJSON(KEY); } catch (_) {}
  const t = new Date(); const z = n => String(n).padStart(2, '0');
  const today = `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
  const isToday = d && d.date === today;
  const fmt = n => (Math.round((Number(n) || 0) * 10000) / 10000).toString();
  const head = { type: 'stack', direction: 'row', alignItems: 'center', gap: 6, children: [
    { type: 'text', text: 'PingMe', font: { size: 15, weight: 'bold' }, textColor: '#1C1C1E', maxLines: 1 },
    { type: 'spacer' },
    { type: 'text', text: today.slice(5), font: { size: 12, weight: 'semibold' }, textColor: '#8E8E93', maxLines: 1 },
  ] };
  const big = (label, value, color) => ({ type: 'stack', direction: 'column', gap: 2, children: [
    { type: 'text', text: label, font: { size: 12, weight: 'semibold' }, textColor: '#8E8E93', maxLines: 1 },
    { type: 'text', text: value, font: { size: 22, weight: 'bold' }, textColor: color, maxLines: 1, minScale: 0.7 },
  ] });
  const line = text => ({ type: 'text', text, font: { size: 13, weight: 'semibold' },
    textColor: '#1C1C1E', maxLines: 1, minScale: 0.8 });
  let body;
  if (!d) {
    body = [big('今日获得', '未签到', '#FF9500'), line('请先抓CK'), line('窗口 06:20 起随机3次')];
  } else if (isToday) {
    body = [big('今日获得 · ' + d.date.slice(5), '+' + fmt(d.total) + ' Coins', '#34C759'),
      line('签到 ' + fmt(d.checkin) + ' / 视频 ' + fmt(d.video)),
      line('余额 ' + (d.balance == null ? '-' : fmt(d.balance)) + ' Coins')];
  } else {
    body = [big('今日未签', '等随机签到', '#FF9500'),
      line('最近获得 ' + d.date.slice(5) + '：+' + fmt(d.total) + ' Coins'),
      line('余额 ' + (d.balance == null ? '-' : fmt(d.balance)) + ' Coins')];
  }
  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: isToday ? '+' + fmt(d.total) : '未签', font: { size: 'caption1', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: 'PingMe ' + (isToday ? '今日 +' + fmt(d.total) + ' Coins' : '今日未签'),
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter, padding: 12, gap: 8,
    children: [head, { type: 'stack', direction: 'column', gap: 6, alignItems: 'start',
      padding: [10, 12, 10, 12], borderRadius: 18, backgroundColor: '#FFFFFF', children: body }] };
}
