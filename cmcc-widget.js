// 中国移动小组件 v20270102f：照爱奇艺干净版式重做，每10分钟刷新
// 总行数封顶防标题被切：标题/分隔/大字/明细≤3/页脚，明细短句两列对齐
export default async function (ctx) {
  const z = n => String(n).padStart(2, '0');
  const t = new Date();
  const today = t.getFullYear() + '-' + z(t.getMonth() + 1) + '-' + z(t.getDate());
  const mid = new Date(); mid.setHours(24, 1, 0, 0);
  const refreshAfter = new Date(Math.min(Date.now() + 600000, mid.getTime())).toISOString();
  let d = null;
  try { d = ctx.storage.getJSON('cmcc_egern_daily_v1'); } catch (_) {}
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) d = null;
  const isToday = !!(d && d.date === today);
  const signTime = (d && d.signTime) || '08:05';
  const gain = d ? String(d.gain || '') : '';

  const txt = (s, size, weight, color, align) => ({ type: 'text', text: String(s),
    font: { size, weight }, textColor: color, textAlign: align || 'left', maxLines: 1, minScale: 0.75 });
  const row = (l, r) => ({ type: 'stack', direction: 'row', alignItems: 'center', gap: 8,
    children: r ? [l, { type: 'spacer' }, r] : [l, { type: 'spacer' }] });
  const cut = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };

  // 明细短句化：只取名称+结果关键词，丢长尾巴
  const short = raw => {
    let s = String(raw || '').trim().replace(/^[✓×]\s*/, '');
    const dup = s.match(/^([^：:]{2,12})[：:]\s*\1[：:]?\s*/);
    if (dup) s = dup[1] + '：' + s.slice(dup[0].length);
    const i = s.search(/[：:]/);
    let name = i > 0 && i <= 12 ? s.slice(0, i).trim() : '';
    let val = i > 0 && i <= 12 ? s.slice(i + 1).trim() : s;
    val = val.split(/[；;，,（(]/)[0].trim();
    const kw = val.match(/今日已签到|已签到|已打卡|已完成|成功|未中奖|中[^，。；]{0,8}奖|阳光值\s*\d+|余额\s*\d+|失败|跳过|待办\s*\d+\s*个|完成\s*\d+\s*个/);
    if (kw) val = kw[0];
    if (!name) {
      const m = s.match(/^([^：:\[【（(\s]{2,10})/);
      name = m ? m[1] : cut(s, 8);
      if (val === name || !kw) val = kw ? kw[0] : '';
    }
    // 名称不截断成残片：已知长名整名保留，超长才省略
    return { name: cut(name, 10), val: cut(val, 14) };
  };
  const detailRow = raw => {
    const p = short(raw);
    const ok = /已签|已打卡|已完成|成功|中奖/.test(p.val) && !/未中/.test(p.val);
    const bad = /失败/.test(p.val);
    return row(txt(p.name, 13, 'semibold', '#1C1C1E'),
      p.val ? txt(p.val, 13, 'semibold', ok ? '#34C759' : bad ? '#FF3B30' : '#48484A', 'right') : null);
  };

  const head = row(
    { type: 'stack', direction: 'row', alignItems: 'center', gap: 8, children: [
      { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5,
        backgroundColor: '#34C759', children: [{ type: 'spacer' }] },
      txt('中国移动', 16, 'bold', '#1C1C1E') ] },
    { type: 'stack', direction: 'row', alignItems: 'center', padding: [5, 11, 5, 11],
      borderRadius: 999, backgroundColor: '#F2F2F7',
      children: [txt((isToday ? '● 已签到 ' : '● 未签到 ') + today.slice(5), 13, 'bold',
        isToday ? '#34C759' : '#FF9500')] });
  const divider = { type: 'stack', direction: 'row', height: 1, backgroundColor: '#E5E5EA',
    children: [{ type: 'spacer' }] };
  const big = (label, value, color) => row(txt(label, 12, 'semibold', '#8E8E93'),
    txt(cut(value, 12), 22, 'bold', color, 'right'));
  const footer = row(txt(signTime + ' 签到', 11, 'semibold', '#AEAEB2'),
    txt('刷新 ' + z(t.getHours()) + ':' + z(t.getMinutes()) + ' · 每10分钟', 11, 'semibold', '#AEAEB2', 'right'));

  let body;
  if (isToday) {
    const seen = new Set();
    const items = String(d.extra || '').split('；').map(x => x.trim())
      .filter(x => x && !seen.has(x) && seen.add(x));
    const good = items.filter(x => /已签|已打卡|成功|中奖/.test(x) && !/失败|未中|：无/.test(x));
    const pick = (good.length ? good : items).slice(0, 3);
    body = [big('今日获得 · ' + today.slice(5), gain || '已签到', '#007AFF'),
      ...pick.map(detailRow)];
    if (!pick.length) body.push(detailRow(d.status || '今日已签到'));
  } else if (d) {
    body = [big('今日未签', '等 ' + signTime, '#FF9500'),
      detailRow('最近获得：' + (gain || '-'))];
  } else {
    body = [big('今日获得', '未签到', '#FF9500'), detailRow('状态：等 ' + signTime + ' 签到')];
  }

  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', refreshAfter, children: [txt(isToday ? (gain || '已签') : '未签', 'caption1', 'bold', '#1C1C1E')] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', refreshAfter, children: [txt('中国移动 ' + (isToday ? '今日获得 ' + (gain || '已签到') : '今日未签'), 'headline', 'semibold', '#1C1C1E')] };
  }
  const card = { type: 'stack', direction: 'column', flex: 1, gap: 7, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: '#FFFFFF',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 },
    children: [head, divider, ...body, footer] };
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter, padding: 10, gap: 8,
    children: [{ type: 'stack', direction: 'row', gap: 8, alignItems: 'center', children: [card] }] };
}
