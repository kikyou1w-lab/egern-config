// 网易云今日小组件（独立版 v20270102a，整宽多行，每10分钟刷新）
export default async function (ctx) {
  const _mid = new Date(); _mid.setHours(24, 1, 0, 0);
  const refreshAfter = new Date(Math.min(Date.now() + 600 * 1000, _mid.getTime())).toISOString();
  let d = null; try { d = ctx.storage.getJSON('netease_egern_daily_v1'); } catch (_) {}
  let acc = null; try { acc = ctx.storage.getJSON('netease_egern_accounts_v1'); } catch (_) {}
  if (!acc || !acc.length) { try { acc = JSON.parse(ctx.storage.get('netease_cookie') || '[]'); } catch (_) {} }
  const hasCK = !!(acc && acc.length);
  const t = new Date(); const z = n => String(n).padStart(2, '0');
  const today = t.getFullYear() + '-' + z(t.getMonth() + 1) + '-' + z(t.getDate());
  const isToday = d && d.date === today;
  const head = { type: 'stack', direction: 'row', alignItems: 'center', gap: 8, children: [
    { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5, backgroundColor: '#E60026', children: [{ type: 'spacer' }] },
    { type: 'text', text: '网易云独立版', font: { size: 16, weight: 'bold' }, textColor: '#1C1C1E', maxLines: 1 },
    { type: 'spacer' },
    { type: 'stack', direction: 'row', alignItems: 'center', padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: '#FFFFFF',
      children: [{ type: 'text', text: (isToday ? '● 已签到' : '● 未签到') + ' ' + today.slice(5), font: { size: 13, weight: 'bold' }, textColor: isToday ? '#34C759' : '#FF9500', maxLines: 1 }] },
  ] };
  const big = (label, value, color) => ({ type: 'stack', direction: 'column', gap: 2, children: [
    { type: 'text', text: label, font: { size: 12, weight: 'semibold' }, textColor: '#8E8E93', maxLines: 1 },
    { type: 'text', text: value, font: { size: 26, weight: 'bold' }, textColor: color, maxLines: 1, minScale: 0.7 },
  ] });
  const line = text => ({ type: 'text', text: text, font: { size: 14, weight: 'semibold' }, textColor: '#1C1C1E', maxLines: 1, minScale: 0.8 });
  let body;
  if (!isToday) {
    body = [big('今日获得', '未签到', '#FF9500'),
      line(hasCK ? 'CK已抓到 · 今日未签到' : '请打开网易云进云贝中心抓CK'),
      line('每天 9/13/17/21/23 点各跑一轮')];
  } else {
    body = [big('今日获得 · ' + d.date.slice(5), '+' + (d.gain || 0) + ' 云贝', (d.gain || 0) > 0 ? '#34C759' : '#FF9500'),
      line('云贝余额 ' + (d.balance != null ? d.balance : '-') + ' · 上轮运行 ' + (d.lastRun || '-'))];
    (d.lines || []).slice(0, 4).forEach(l => body.push(line(String(l).replace(/^[✅⚠️❌ℹ️⏭️]\s*/, ''))));
  }
  body.push({ type: 'text', text: '独立版 v20270102a · 每10分钟刷新', font: { size: 12, weight: 'semibold' }, textColor: '#8E8E93', maxLines: 1 });
  const card = { type: 'stack', direction: 'column', flex: 1, gap: 6, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: '#FFFFFF',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 }, children: body };
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter: refreshAfter, padding: 10, gap: 8,
    children: [head, { type: 'stack', direction: 'row', gap: 8, alignItems: 'center', children: [card] }] };
}
