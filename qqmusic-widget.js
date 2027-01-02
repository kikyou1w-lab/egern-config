// QQ音乐小组件（medium 宽幅，探针同款整宽白卡）— Egern generic 脚本，每10分钟刷新（20270102h 已得金币不再误报未签到）
// 数据来自 qqmusic-egern.js 写入的 storage（qqmusic_egern_daily_v1）；今日获得最显眼，跨天显示今日未签+最近一次获得。
// 布局照 proxyhub-probe-widget-v8.js：根 padding 10、cards 为 row、leftCard flex:1 整宽。
export default async function (ctx) {
  const KEY = 'qqmusic_egern_daily_v1';
  const _mid=new Date();_mid.setHours(24,1,0,0);const refreshAfter=new Date(Math.min(Date.now()+600*1000,_mid.getTime())).toISOString();
  let d = null; try { d = ctx.storage.getJSON(KEY); } catch (_) {} if(!d||typeof d.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) d=null;
  let ck = null; try { ck = ctx.storage.getJSON('qqmusic_qx_data'); } catch (_) {}
  if (!ck) { try { ck = ctx.storage.get('qqmusic_qx_data'); } catch (_) {} }
  const hasCK = !!(ck && (typeof ck === 'string' ? ck.length > 2 : Object.keys(ck).length));
  const t = new Date(); const z = n => String(n).padStart(2, '0');
  const today = `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
  const isToday = d && d.date === today;
  // 真实签到状态：daily 带 signed 才算已签；旧记录无 signed 时只认状态文案，
  // 今天写过记录（心跳/签到失败）不等于已签到。
  const signed = !!(isToday && (d.signed === true || /签到成功|今日已签到/.test(d.status || '')));
  const ranToday = !!(isToday && (signed || Number(d.coins || 0) > 0 || /\+\d+\s*金币/.test(d.gain || '')));
  const envH = parseInt(ctx.env && ctx.env['签到小时'], 10);
  const envM = parseInt(ctx.env && ctx.env['签到分钟'], 10);
  const signTime = (envH >= 0 && envH <= 23 && envM >= 0 && envM <= 59)
    ? z(envH) + ':' + z(envM) : ((d && d.signTime) || '00:00');
  const gain = d ? (d.gain || '') : '';

  // 标题行：绿方块 + 标题 + 白色胶囊（探针同款）
  const head = { type: 'stack', direction: 'row', alignItems: 'center', gap: 8, children: [
    { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5, backgroundColor: '#34C759', children: [{ type: 'spacer' }] },
    { type: 'text', text: 'QQ音乐', font: { size: 16, weight: 'bold' }, textColor: '#1C1C1E', textAlign: 'left', maxLines: 1 },
    { type: 'spacer' },
    { type: 'stack', direction: 'row', alignItems: 'center', padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: '#F2F2F7', children: [{ type: 'text', text: (signed ? '● 已签到' : (ranToday ? '● 今日已跑' : '● 未签到')) + ' ' + today.slice(5), font: { size: 13, weight: 'bold' }, textColor: signed ? '#34C759' : '#FF9500', maxLines: 1 }] },
  ] };

  const _txt = (text, size, weight, color) => ({ type: 'text', text: String(text == null ? '' : text),
    font: { size: size, weight: weight }, textColor: color, textAlign: 'left', maxLines: 1, minScale: 0.7 });
  const _row = (left, right) => ({ type: 'stack', direction: 'row', alignItems: 'center', gap: 6,
    children: right ? [left, { type: 'spacer' }, right] : [left, { type: 'spacer' }] });
  const _divider = { type: 'stack', direction: 'row', height: 1, backgroundColor: '#E5E5EA',
    children: [{ type: 'spacer' }] };
  // 今日获得大字行：标签左、大字右，整行 row+spacer 撑满（旧 column 子项缩宽居中致左边空白偏右）
  const big = (label, value, color) => _row(_txt(label, 12, 'semibold', '#8E8E93'),
    _txt(value, 22, 'bold', color || '#1C1C1E'));
  const line = (text, maxLines) => {
    let s = String(text == null ? '' : text).trim();
    // 去重复前缀「周三抢券：周三抢券：…」
    const dup = s.match(/^([^：:]{2,12})[：:]\s*\1[：:]?\s*/);
    if (dup) s = s.slice(dup[0].length) ? dup[1] + '：' + s.slice(dup[0].length) : dup[1];
    if (/^(刷新时间|上轮运行)/.test(s)) return _row(_txt(s, 11, 'semibold', '#AEAEB2'));
    let i = s.search(/[：:]/); if (i > 0 && /\d/.test(s[i-1]) && /\d/.test(s[i+1] || '')) i = -1;
    if (i > 0 && i <= 12) {
      const name = s.slice(0, i).trim(), val = s.slice(i + 1).trim();
      const ok = /成功|已签|已完成|已打卡|已领|完成|中奖|\+\d/.test(val) && !/没|未|失败|未中/.test(val);
      const bad = /失败|失效|待重抓|错误/.test(val);
      return _row(_txt(name, 13, 'semibold', '#1C1C1E'),
        _txt(val, 13, 'semibold', ok ? '#34C759' : (bad ? '#FF3B30' : '#48484A')));
    }
    return _row(_txt(s, 13, 'semibold', '#1C1C1E'));
  };

  let body;
  if (!d) {
    body = [big('今日获得 · ' + today.slice(5), '未签到', '#FF9500'),
      line(hasCK ? 'CK已抓到·今日未签到' : '请先抓CK'),
      line('签到时间 ' + signTime)];
  } else if (isToday && signed) {
    body = [big('今日获得 · ' + d.date.slice(5), gain || '已签到', '#31C27C'),
      line(d.status || '已签到'),
      line((d.extra ? d.extra + ' · ' : '') + signTime + ' 签到')];
  } else if (isToday) {
    body = [big('今日获得 · ' + today.slice(5), gain || '已跑', '#FF9500'),
      line(d.status || '今日已跑，签到状态待确认'),
      line((d.extra ? d.extra + ' · ' : '') + signTime + ' 签到')];
  } else {
    body = [big('今日未签 · ' + today.slice(5), '等 ' + signTime, '#FF9500'),
      line('最近获得 ' + d.date.slice(5) + '：' + (gain || '-')),
      line(d.status || '')];
  }
  // 上轮运行=脚本每5分钟真跑的时间（静默轮次也记），刷新=小组件自身10分钟刷新，别混。
  const lastRun = (d && d.lastRunAt) || (d && d.updatedAt ? String(d.updatedAt).slice(11, 16) : '');
  body.push(line((lastRun ? '上轮运行 ' + lastRun + ' · ' : '') + '每5分钟跑 · 小组件' + z(t.getHours()) + ':' + z(t.getMinutes()) + '刷新'));

  // 整宽白卡：必须经 cards row 包裹，leftCard flex:1 才横向占满（探针同款）
  const leftCard = lines => ({
    type: 'stack', direction: 'column', flex: 1, gap: 6, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: '#FFFFFF',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 },
    children: [head, _divider, ...lines],
  });
  const cards = {
    type: 'stack', direction: 'row', gap: 8, alignItems: 'center',
    children: [leftCard(body)],
  };

  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: signed ? (gain || '已签') : '未签', font: { size: 'caption1', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: 'QQ音乐 ' + (signed ? '今日获得 ' + (gain || '已签到') : '今日未签'),
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter,
    padding: 10, gap: 8, children: [cards] };
}
