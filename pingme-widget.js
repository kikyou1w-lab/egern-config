// PingMe今日奖励小组件（medium 宽幅，探针同款多行白卡）— Egern generic 脚本，每10分钟刷新（20270102d 统一整宽白卡左对齐版式）
// 数据来自 pingme-egern.js 写入的 storage（pingme_egern_daily_v1）；今日获得最显眼，跨天显示今日未签+最近一次获得。
export default async function (ctx) {
  const KEY = 'pingme_egern_daily_v1';
  const _mid=new Date();_mid.setHours(24,1,0,0);const refreshAfter=new Date(Math.min(Date.now()+600*1000,_mid.getTime())).toISOString();
  let d = null; try { d = ctx.storage.getJSON(KEY); } catch (_) {} if(!d||typeof d.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d.date)) d=null;
  let ck = null; try { ck = ctx.storage.getJSON('pingme_egern_accounts_v1'); } catch (_) {}
  if (!ck) { try { ck = ctx.storage.get('pingme_egern_accounts_v1'); } catch (_) {} }
  const hasCK = !!(ck && (typeof ck === 'string' ? ck.length > 2 : Object.keys(ck).length));
  const t = new Date(); const z = n => String(n).padStart(2, '0');
  const today = `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}`;
  const isToday = d && d.date === today;
  const fmt = n => (Math.round((Number(n) || 0) * 10000) / 10000).toString();
  const signedToday = isToday && (d.checkinState === 'done' || d.checkinState === 'already' || Number(d.total) > 0 || !(Number(d.ver) >= 2));
  const head = { type: 'stack', direction: 'row', alignItems: 'center', gap: 8, children: [
    { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5, backgroundColor: '#34C759', children: [{ type: 'spacer' }] },
    { type: 'text', text: 'PingMe', font: { size: 16, weight: 'bold' }, textColor: '#1C1C1E', textAlign: 'left', maxLines: 1 },
    { type: 'spacer' },
    { type: 'stack', direction: 'row', alignItems: 'center', padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: '#F2F2F7', children: [{ type: 'text', text: (signedToday ? '● 已签到' : (isToday ? '● 已运行' : '● 未签到')) + ' ' + today.slice(5), font: { size: 13, weight: 'bold' }, textColor: signedToday ? '#34C759' : '#FF9500', maxLines: 1 }] },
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
  // 照探针 proxyhub-probe-widget-v8：cards 横排 + leftCard flex:1 横向撑满整宽。
  // 原来白卡直接放在纵向根里、flex:1 只撑高度，宽度按内容收缩，才半宽靠左。
  const leftCard = lines => ({ type: 'stack', direction: 'column', flex: 1, gap: 6, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: '#FFFFFF',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 }, children: [head, _divider, ...lines] });
  let body;
  if (!d) {
    body = [big('今日获得', '未签到', '#FF9500'), line(hasCK ? 'CK已抓到·今日未签到' : '请先抓CK'), line('窗口 06:20 起随机3次')];
  } else if (isToday) {
    const total = Number(d.total) || 0;
    body = [big('今日获得 · ' + d.date.slice(5), '+' + fmt(total) + ' Coins', total > 0 ? '#34C759' : '#FF9500'),
      line('签到 ' + fmt(d.checkin) + ' / 视频 ' + fmt(d.video) + (Number(d.extraCoins) > 0 ? ' / 余额差补记 ' + fmt(d.extraCoins) : '')),
      line('余额 ' + (d.balance == null ? '-' : fmt(d.balance)) + ' Coins' + (d.runs ? ' · 今日跑 ' + d.runs + ' 轮' : ''))];
    if (!(total > 0)) {
      // +0 必须说清原因，不再绿字 +0 让老板猜（2027-01-01）
      let reason = '';
      if (!(Number(d.ver) >= 2)) reason = '旧版未记奖励原因，更新后自动补跑复查';
      else {
        const parts = [];
        if (d.checkinReason) parts.push('签到：' + d.checkinReason);
        else if (d.checkinState === 'already') parts.push('签到：今日已完成');
        if (d.videoReason) parts.push('视频：' + d.videoReason);
        else if (d.videoState === 'notallow') parts.push('视频：当前不可领取');
        reason = parts.join('；') || '本轮签到与视频均未到账奖励';
      }
      body.push(line(reason));
    } else {
      // 视频不可领/出错原因常显(审计): 有到账也不藏
      if (d.videoReason && (d.videoState === 'notallow' || d.videoState === 'error' || d.videoState === 'none'))
        body.push(line('视频：' + d.videoReason));
      else if (Number(d.priorDelta) > 0 && Number(d.extraCoins) > 0)
        body.push(line('含运行前已到账（按昨日余额差估算）'));
    }
  } else {
    body = [big('今日未签', '等随机签到', '#FF9500'),
      line('最近获得 ' + d.date.slice(5) + '：+' + fmt(d.total) + ' Coins'),
      line('余额 ' + (d.balance == null ? '-' : fmt(d.balance)) + ' Coins')];
  }
  body.push(line('刷新时间 ' + z(t.getHours()) + ':' + z(t.getMinutes()) + ' · 每10分钟刷新'));
  if (ctx.widgetFamily === 'accessoryCircular') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: isToday ? '+' + fmt(d.total) : '未签', font: { size: 'caption1', weight: 'bold' } }] };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return { type: 'widget', refreshAfter, children: [{ type: 'text',
      text: 'PingMe ' + (isToday ? '今日 +' + fmt(d.total) + ' Coins' : '今日未签'),
      font: { size: 'headline', weight: 'semibold' } }] };
  }
  const cards = { type: 'stack', direction: 'row', gap: 8, alignItems: 'center',
    children: [leftCard(body)] };
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter, padding: 10, gap: 8,
    children: [cards] };
}
