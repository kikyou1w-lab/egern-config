// 腾讯视频小组件（medium 宽幅，探针同款多行白卡）— Egern generic 脚本，每10分钟刷新（20270102f 失败原因单独一行）
// 数据来自 签到脚本 写入的 storage（txsp_egern_daily_v1）；今日获得最显眼，跨天显示今日未签+最近一次获得。
export default async function (ctx) {
  const KEY = 'txsp_egern_daily_v1';
  const _mid=new Date();_mid.setHours(24,1,0,0);const refreshAfter=new Date(Math.min(Date.now()+600*1000,_mid.getTime())).toISOString();
  let d = null; try { d = ctx.storage.getJSON(KEY); } catch (_) {} if(!d||typeof d.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) d=null;
  let ck = null; try { ck = ctx.storage.getJSON('txsp_egern_state_v1'); } catch (_) {}
  if (!ck) { try { ck = ctx.storage.get('txsp_egern_state_v1'); } catch (_) {} }
  const hasCK = !!(ck && (typeof ck === 'string' ? ck.length > 2 : Object.keys(ck).length));
  const t = new Date(); const z = n => String(n).padStart(2, '0');
  const today = `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
  const isToday = d && d.date === today;
  const envH = parseInt(ctx.env && ctx.env['签到小时'], 10);
  const envM = parseInt(ctx.env && ctx.env['签到分钟'], 10);
  const signTime = (envH >= 0 && envH <= 23 && envM >= 0 && envM <= 59)
    ? z(envH) + ':' + z(envM) : ((d && d.signTime) || '08:25');
  const gain = d ? (d.gain || '') : '';
  // 失败原因落盘单独一行：今日失败且晚于今日成功记录才显示（成功后脚本已清）
  let fail = null; try { fail = ctx.storage.getJSON('txsp_egern_fail_v1'); } catch (_) {}
  const failToday = fail && fail.date === today && fail.reason &&
    (!isToday || (fail.ts || 0) > ((d && d.ts) || 0));
  const head = { type: 'stack', direction: 'row', alignItems: 'center', gap: 8, children: [
    { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5, backgroundColor: '#34C759', children: [{ type: 'spacer' }] },
    { type: 'text', text: '腾讯视频', font: { size: 16, weight: 'bold' }, textColor: '#1C1C1E', textAlign: 'left', maxLines: 1 },
    { type: 'spacer' },
    { type: 'stack', direction: 'row', alignItems: 'center', padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: '#F2F2F7', children: [{ type: 'text', text: (isToday ? '● 已签到' : '● 未签到') + ' ' + today.slice(5), font: { size: 13, weight: 'bold' }, textColor: isToday ? '#34C759' : '#FF9500', maxLines: 1 }] },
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
  const failRow = failToday ? _row({ type: 'text',
    text: '失败：' + String(fail.reason).slice(0, 90),
    font: { size: 12, weight: 'semibold' }, textColor: '#FF3B30',
    textAlign: 'left', maxLines: 2, minScale: 0.8 }) : null;
  let body;
  if (!d) {
    body = [big('今日获得', '未签到', '#FF9500'), line(hasCK ? 'CK已抓到·今日未签到' : '请先抓CK'), line('签到时间 ' + signTime)];
  } else if (isToday) {
    body = [big('今日获得 · ' + d.date.slice(5), gain || '已签到', '#FF6A00'),
      line(d.status || '已签到'), line((d.extra ? d.extra + ' · ' : '') + signTime + ' 签到')];
  } else {
    const pastSign = (t.getHours()*60+t.getMinutes()) >= (parseInt(signTime.slice(0,2),10)*60+parseInt(signTime.slice(3,5),10));
    const needRe = !!(ck && typeof ck === 'object' && ck.needRecapture);
    body = pastSign
      ? [big('今日未签', needRe ? 'CK失效待重抓' : '已过 ' + signTime + ' 未签到', '#FF3B30'),
         line(needRe ? '微信小程序或Safari登录v.qq.com重抓CK' : '等自动补跑或点手动版'),
         line('最近获得 ' + d.date.slice(5) + '：' + (gain || '-'))]
      : [big('今日未签', '等 ' + signTime, '#FF9500'),
         line('最近获得 ' + d.date.slice(5) + '：' + (gain || '-')), line(d.status || '')];
  }
  if (failRow) body.push(failRow);
  body.push(line('刷新时间 ' + z(t.getHours()) + ':' + z(t.getMinutes()) + ' · 每10分钟刷新'));
  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: isToday ? (gain || '已签') : '未签', font: { size: 'caption1', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: '腾讯视频 ' + (isToday ? '今日获得 ' + (gain || '已签到') : '今日未签'),
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  // 照探针 proxyhub-probe-widget-v8：根 padding 10，cards 行包裹，leftCard flex:1 撑满整宽
  // （白卡直接挂根列下时 flex 只管纵向、宽度按内容收缩，会变成半宽靠左）
  const leftCard = { type: 'stack', direction: 'column', flex: 1, gap: 6, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: '#FFFFFF',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 },
    children: [head, _divider, ...body] };
  const cards = { type: 'stack', direction: 'row', gap: 8, alignItems: 'center',
    children: [leftCard] };
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter, padding: 10, gap: 8,
    children: [cards] };
}
