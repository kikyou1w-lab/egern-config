// 网易云今日小组件（独立版 v20270102c，整宽白卡，每10分钟刷新）
// 版式：一张整宽白卡铺满；每行都是 row + spacer 撑满横向，文字强制左对齐，
// 避免 column 子项缩到内容宽后被居中（旧版左边大片空白、内容整体偏右）。
export default async function (ctx) {
  const _mid = new Date(); _mid.setHours(24, 1, 0, 0);
  const refreshAfter = new Date(Math.min(Date.now() + 600 * 1000, _mid.getTime())).toISOString();
  let d = null; try { d = ctx.storage.getJSON('netease_egern_daily_v1'); } catch (_) {}
  let acc = null; try { acc = ctx.storage.getJSON('netease_egern_accounts_v1'); } catch (_) {}
  if (!acc || !acc.length) { try { acc = JSON.parse(ctx.storage.get('netease_cookie') || '[]'); } catch (_) {} }
  const hasCK = !!(acc && acc.length);
  const t = new Date(); const z = n => String(n).padStart(2, '0');
  const today = t.getFullYear() + '-' + z(t.getMonth() + 1) + '-' + z(t.getDate());
  const isToday = !!(d && d.date === today);
  const gain = isToday ? (d.gain || 0) : 0;

  const txt = (text, size, weight, color) => ({ type: 'text', text: String(text),
    font: { size: size, weight: weight }, textColor: color, textAlign: 'left', maxLines: 1, minScale: 0.75 });
  // 整行：左文字 + spacer 撑满，右文字贴右边缘
  const row = (left, right) => ({ type: 'stack', direction: 'row', alignItems: 'center', gap: 6,
    children: right ? [left, { type: 'spacer' }, right] : [left, { type: 'spacer' }] });

  // 标题 + 今日获得同一行：红方块 + 网易云音乐 …… +60 云贝
  const titleRow = { type: 'stack', direction: 'row', alignItems: 'center', gap: 7, children: [
    { type: 'stack', direction: 'row', width: 16, height: 16, borderRadius: 5, backgroundColor: '#E60026', children: [{ type: 'spacer' }] },
    txt('网易云音乐', 15, 'bold', '#1C1C1E'),
    txt('今日获得', 12, 'semibold', '#8E8E93'),
    { type: 'spacer' },
    txt(isToday ? '+' + gain + ' 云贝' : '未签到', 22, 'bold',
      isToday ? (gain > 0 ? '#34C759' : '#FF9500') : '#FF9500'),
  ] };

  const rows = [titleRow];

  // 余额行：左余额，右状态胶囊文字
  if (isToday) {
    rows.push(row(
      txt('云贝余额 ' + (d.balance != null ? d.balance : '-'), 13, 'semibold', '#48484A'),
      txt('● 已签到 ' + today.slice(5) + (d.lastRun ? ' · ' + d.lastRun : ''), 12, 'bold', '#34C759')));
  } else {
    rows.push(row(
      txt(hasCK ? 'CK已抓到 · 今日未签到' : '请打开网易云进云贝中心抓CK', 13, 'semibold', '#48484A'),
      txt('● 未签到 ' + today.slice(5), 12, 'bold', '#FF9500')));
    rows.push(row(txt('每天 9/13/17/21/23 点各跑一轮', 13, 'semibold', '#48484A')));
  }

  // 分隔线
  rows.push({ type: 'stack', direction: 'row', height: 1, backgroundColor: '#E5E5EA',
    children: [{ type: 'spacer' }] });

  // 明细逐行：名称左、结果右，两列对齐
  if (isToday) {
    const _all = (d.lines || []).filter(l => !/^云贝余额/.test(String(l)));
    const _gainLines = _all.filter(l => /\+\d+/.test(String(l)));
    const _picked = _gainLines.concat(_all.filter(l => _gainLines.indexOf(l) < 0)).slice(0, 4);
    _picked.forEach(l => {
      const s = String(l).replace(/^[✅⚠️❌ℹ️⏭️]\s*/, '');
      const i = s.search(/[:：]/);
      if (i > 0 && i < 12) {
        const name = s.slice(0, i).trim(), val = s.slice(i + 1).trim();
        const ok = /成功|已签|已完成|已领|完成/.test(val) && !/没|未|失败/.test(val);
        rows.push(row(txt(name, 13, 'semibold', '#1C1C1E'),
          txt(val, 13, 'semibold', ok ? '#34C759' : '#48484A')));
      } else {
        rows.push(row(txt(s, 13, 'semibold', '#1C1C1E')));
      }
    });
  }

  // 页脚
  rows.push(row(
    txt('独立版 v20270102c', 11, 'semibold', '#AEAEB2'),
    txt(z(t.getHours()) + ':' + z(t.getMinutes()) + ' 刷新 · 每10分钟', 11, 'semibold', '#AEAEB2')));

  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: isToday ? '+' + gain : '未签', font: { size: 'caption1', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: '网易云 ' + (isToday ? '今日获得 +' + gain + ' 云贝' : '今日未签'),
      font: { size: 'headline', weight: 'semibold' } }] };
  }

  // 整宽白卡：经 row 包裹 + flex:1 横向吃满；卡内 column alignItems start，
  // 每行 row 自带 spacer 撑满，左右边距 padding 14 对称。
  const card = { type: 'stack', direction: 'column', flex: 1, gap: 7, alignItems: 'start',
    padding: [13, 14, 13, 14], borderRadius: 20, backgroundColor: '#FFFFFF',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 }, children: rows };
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter, padding: 10, gap: 8,
    children: [{ type: 'stack', direction: 'row', gap: 8, alignItems: 'center', children: [card] }] };
}
