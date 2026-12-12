// ProxyHub 探针小组件 — Egern generic 脚本（液态玻璃外观，黑色字体）
// 数据：每天自动更新任务把最新数字写进公开仓库 kikyou1w-lab/egern-config 的 proxyhub-probe.json，
// 小组件从 raw.githubusercontent 拉（公开文件，只有请求数/播放数等数字，没有账号密码）。
// 显示：面板 Worker 近24h请求/错误、域名 xing8.kdns.fr 请求量、守候/折纸/步兵今日播放。

export default async function(ctx) {
  const API = 'https://raw.githubusercontent.com/kikyou1w-lab/egern-config/main/proxyhub-probe.json';
  const refreshAfter = new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString();
  const PANEL_URL = 'https://xing8.kdns.fr';

  const glassSvg = 'data:image/svg+xml,' + encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 200' preserveAspectRatio='none'>"
    + '<defs>'
    + "<linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>"
    + "<stop offset='0' stop-color='#FFFFFF' stop-opacity='0.38'/>"
    + "<stop offset='0.45' stop-color='#FFFFFF' stop-opacity='0.10'/>"
    + "<stop offset='1' stop-color='#A8C4E8' stop-opacity='0.28'/>"
    + '</linearGradient>'
    + "<radialGradient id='s' cx='0.18' cy='0.08' r='0.6'>"
    + "<stop offset='0' stop-color='#FFFFFF' stop-opacity='0.5'/>"
    + "<stop offset='1' stop-color='#FFFFFF' stop-opacity='0'/>"
    + '</radialGradient>'
    + '</defs>'
    + "<rect x='0' y='0' width='400' height='200' rx='28' fill='url(#g)'/>"
    + "<rect x='0' y='0' width='400' height='200' rx='28' fill='url(#s)'/>"
    + "<rect x='1.5' y='1.5' width='397' height='197' rx='26' fill='none' stroke='#FFFFFF' stroke-opacity='0.45' stroke-width='2'/>"
    + "<rect x='30' y='8' width='150' height='5' rx='2.5' fill='#FFFFFF' fill-opacity='0.55'/>"
    + '</svg>'
  );
  const glassGrad = {
    type: 'linear',
    colors: ['#FFFFFF59', '#FFFFFF26', '#A8C4E840'],
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 1, y: 1 },
  };

  const ink = '#000000';
  const softInk = '#000000B3';
  const textShadow = {
    shadowColor: '#FFFFFF99',
    shadowRadius: 3,
    shadowOffset: { x: 0, y: 1 },
  };

  const fail = (msg) => ({
    type: 'widget',
    padding: 16,
    children: [{
      type: 'text',
      text: msg || '探针加载失败',
      font: { size: 'headline', weight: 'semibold' },
      textColor: '#FF3B30',
    }],
  });

  let d;
  try {
    const resp = await ctx.http.get(API);
    d = await resp.json();
  } catch (e) {
    return fail('探针加载失败');
  }
  if (!d || typeof d.worker_requests_24h !== 'number') return fail('探针加载失败');

  const req = d.worker_requests_24h;
  const err = d.worker_errors_24h || 0;
  const zoneReq = d.zone_requests_24h || 0;
  const plays = d.plays_today || {};
  const playLine = '守候 ' + (plays.shouhou || 0) + ' · 折纸 ' + (plays.zhezhi || 0) + ' · 步兵 ' + (plays.bubing || 0);
  const updated = d.updated_at || '';

  if (ctx.widgetFamily === 'accessoryCircular') {
    return {
      type: 'widget',
      url: PANEL_URL,
      children: [{
        type: 'text',
        text: String(req),
        font: { size: 'title3', weight: 'bold' },
        textColor: ink,
      }],
    };
  }
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return {
      type: 'widget',
      url: PANEL_URL,
      children: [{
        type: 'text',
        text: '探针 请求 ' + req + ' 错误 ' + err,
        font: { size: 'headline', weight: 'semibold' },
        textColor: ink,
      }],
    };
  }
  if (ctx.widgetFamily === 'systemSmall') {
    return {
      type: 'widget',
      url: PANEL_URL,
      backgroundImage: glassSvg,
      backgroundGradient: glassGrad,
      backgroundColor: '#E8EEF7',
      padding: 16,
      refreshAfter: refreshAfter,
      children: [
        {
          type: 'text',
          text: 'ProxyHub 探针',
          font: { size: 'subheadline', weight: 'semibold' },
          textColor: softInk,
          ...textShadow,
        },
        {
          type: 'text',
          text: String(req),
          font: { size: 'largeTitle', weight: 'bold' },
          textColor: ink,
          ...textShadow,
        },
        {
          type: 'text',
          text: '24h 请求 · 错误 ' + err,
          font: { size: 'subheadline' },
          textColor: ink,
          ...textShadow,
        },
        { type: 'spacer' },
        {
          type: 'text',
          text: '今日播放 ' + playLine,
          font: { size: 'caption1' },
          textColor: softInk,
        },
      ],
    };
  }
  return {
    type: 'widget',
    url: PANEL_URL,
    backgroundImage: glassSvg,
    backgroundGradient: glassGrad,
    backgroundColor: '#E8EEF7',
    padding: 16,
    refreshAfter: refreshAfter,
    children: [
      {
        type: 'stack',
        direction: 'row',
        alignItems: 'center',
        gap: 8,
        children: [
          {
            type: 'image',
            src: 'sf-symbol:gauge.with.dots.needle.33percent',
            color: '#000000',
            width: 20,
            height: 20,
          },
          {
            type: 'text',
            text: 'ProxyHub 探针',
            font: { size: 'headline', weight: 'bold' },
            textColor: ink,
            ...textShadow,
          },
          { type: 'spacer' },
          {
            type: 'text',
            text: req + ' 请求',
            font: { size: 'title2', weight: 'bold' },
            textColor: ink,
            ...textShadow,
          },
        ],
      },
      { type: 'spacer' },
      {
        type: 'stack',
        direction: 'column',
        gap: 4,
        children: [
          {
            type: 'text',
            text: 'Worker 24h 请求 ' + req + ' · 错误 ' + err,
            font: { size: 'subheadline' },
            textColor: ink,
            ...textShadow,
          },
          {
            type: 'text',
            text: '域名 xing8.kdns.fr 请求 ' + zoneReq,
            font: { size: 'subheadline' },
            textColor: ink,
            ...textShadow,
          },
          {
            type: 'text',
            text: '今日播放 ' + playLine,
            font: { size: 'subheadline' },
            textColor: softInk,
          },
          {
            type: 'text',
            text: '更新于 ' + updated,
            font: { size: 'caption1' },
            textColor: softInk,
          },
        ],
      },
    ],
  };
}
