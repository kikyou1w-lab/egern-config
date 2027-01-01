// PingMe今日奖励小组件（medium 宽幅，探针同款多行白卡）— Egern generic 脚本，每10分钟刷新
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
    { type: 'text', text: 'PingMe', font: { size: 16, weight: 'bold' }, textColor: '#1C1C1E', maxLines: 1 },
    { type: 'spacer' },
    { type: 'stack', direction: 'row', alignItems: 'center', padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: '#FFFFFF', children: [{ type: 'text', text: (signedToday ? '● 已签到' : (isToday ? '● 已运行' : '● 未签到')) + ' ' + today.slice(5), font: { size: 13, weight: 'bold' }, textColor: signedToday ? '#34C759' : '#FF9500', maxLines: 1 }] },
  ] };
  const big = (label, value, color) => ({ type: 'stack', direction: 'column', gap: 2, children: [
    { type: 'text', text: label, font: { size: 12, weight: 'semibold' }, textColor: '#8E8E93', maxLines: 1 },
    { type: 'text', text: value, font: { size: 26, weight: 'bold' }, textColor: color, maxLines: 1, minScale: 0.7 },
  ] });
  const line = text => ({ type: 'text', text, font: { size: 14, weight: 'semibold' },
    textColor: '#1C1C1E', textAlign: 'left', maxLines: 1, minScale: 0.8 });
  // 照探针 proxyhub-probe-widget-v8：cards 横排 + leftCard flex:1 横向撑满整宽。
  // 原来白卡直接放在纵向根里、flex:1 只撑高度，宽度按内容收缩，才半宽靠左。
  const leftCard = lines => ({ type: 'stack', direction: 'column', flex: 1, gap: 6, alignItems: 'start',
    padding: [12, 14, 12, 14], borderRadius: 20, backgroundColor: '#FFFFFF',
    shadowColor: '#00000014', shadowRadius: 6, shadowOffset: { x: 0, y: 2 }, children: lines });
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
    children: [head, cards] };
}
