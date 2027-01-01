// 腾讯视频小组件（medium 宽幅，探针同款多行白卡）— Egern generic 脚本，每10分钟刷新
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
  const head = { type: 'stack', direction: 'row', alignItems: 'center', gap: 8, children: [
    { type: 'stack', direction: 'row', width: 18, height: 18, borderRadius: 5, backgroundColor: '#34C759', children: [{ type: 'spacer' }] },
    { type: 'text', text: '腾讯视频', font: { size: 16, weight: 'bold' }, textColor: '#1C1C1E', maxLines: 1 },
    { type: 'spacer' },
    { type: 'stack', direction: 'row', alignItems: 'center', padding: [5, 11, 5, 11], borderRadius: 999, backgroundColor: '#FFFFFF', children: [{ type: 'text', text: (isToday ? '● 已签到' : '● 未签到') + ' ' + today.slice(5), font: { size: 13, weight: 'bold' }, textColor: isToday ? '#34C759' : '#FF9500', maxLines: 1 }] },
  ] };
  const big = (label, value, color) => ({ type: 'stack', direction: 'column', gap: 2, children: [
    { type: 'text', text: label, font: { size: 12, weight: 'semibold' }, textColor: '#8E8E93', maxLines: 1 },
    { type: 'text', text: value, font: { size: 26, weight: 'bold' }, textColor: color || '#1C1C1E', maxLines: 2, minScale: 0.7 },
  ] });
  const line = text => ({ type: 'text', text, font: { size: 14, weight: 'semibold' },
    textColor: '#1C1C1E', maxLines: 1, minScale: 0.8 });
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
    children: body };
  const cards = { type: 'stack', direction: 'row', gap: 8, alignItems: 'center',
    children: [leftCard] };
  return { type: 'widget', backgroundColor: '#F2F2F7', refreshAfter, padding: 10, gap: 8,
    children: [head, cards] };
}
