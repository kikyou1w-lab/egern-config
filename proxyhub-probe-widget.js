// ProxyHub 探针小组件 — Egern generic 脚本（深色渐变仪表盘风）
// 数据：每天自动更新任务把最新数字写进公开仓库 kikyou1w-lab/egern-config 的 proxyhub-probe.json，
// 小组件从 raw.githubusercontent 拉（公开文件，只有请求数/播放数等数字，没有账号密码）。
// 显示：面板 Worker 近24h请求/错误、域名 xing8.kdns.fr 请求量与流量、守候/折纸/步兵今日播放。
// 外观：深蓝渐变底 + 橙/青光晕（内联 SVG 背景），白色大数字，状态药丸（错误 0 绿「正常」，
// 有错误红提醒），三节点彩色小卡片。没有系统级模糊接口，光晕和半透明卡片是模拟出来的。

export default async function(ctx) {
  const API = 'https://raw.githubusercontent.com/kikyou1w-lab/egern-config/main/proxyhub-probe.json';
  const refreshAfter = new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString();
  const PANEL_URL = 'https://xing8.kdns.fr';

  // 背景：深蓝对角渐变 + 右上橙色光晕 + 左下青色光晕 + 顶部细高光线
  const bgSvg = 'data:image/svg+xml,' + encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 200' preserveAspectRatio='none'>"
    + '<defs>'
    + "<linearGradient id='g' x1='0' y1='0' x2='1' y2='1'>"
    + "<stop offset='0' stop-color='#0B1226'/>"
    + "<stop offset='0.55' stop-color='#13294B'/>"
    + "<stop offset='1' stop-color='#0C3547'/>"
    + '</linearGradient>'
    + "<radialGradient id='o' cx='0.92' cy='0.02' r='0.55'>"
    + "<stop offset='0' stop-color='#F6821F' stop-opacity='0.42'/>"
    + "<stop offset='1' stop-color='#F6821F' stop-opacity='0'/>"
    + '</radialGradient>'
    + "<radialGradient id='c' cx='0.04' cy='1' r='0.6'>"
    + "<stop offset='0' stop-color='#2DD4EE' stop-opacity='0.30'/>"
    + "<stop offset='1' stop-color='#2DD4EE' stop-opacity='0'/>"
    + '</radialGradient>'
    + '</defs>'
    + "<rect x='0' y='0' width='400' height='200' fill='url(#g)'/>"
    + "<rect x='0' y='0' width='400' height='200' fill='url(#o)'/>"
    + "<rect x='0' y='0' width='400' height='200' fill='url(#c)'/>"
    + "<rect x='0' y='0' width='400' height='1.5' fill='#FFFFFF' fill-opacity='0.28'/>"
    + '</svg>'
  );
  // 兜底渐变（SVG 渲染失败时显示）
  const bgGrad = {
    type: 'linear',
    colors: ['#0B1226', '#13294B', '#0C3547'],
    stops: [0, 0.55, 1],
    startPoint: { x: 0, y: 0 },
    endPoint: { x: 1, y: 1 },
  };

  const white = '#FFFFFF';
  const soft = '#FFFFFFB8';
  const faint = '#FFFFFF80';
  const orange = '#FFA940';
  const cyan = '#4CC9F0';
  const green = '#30D158';
  const red = '#FF453A';

  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const fmtBytes = (b) => {
    if (!b) return '0 MB';
    if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
    return (b / 1048576).toFixed(0) + ' MB';
  };

  const fail = (msg) => ({
    type: 'widget',
    backgroundImage: bgSvg,
    backgroundGradient: bgGrad,
    backgroundColor: '#0B1226',
    padding: 16,
    children: [{
      type: 'text',
      text: msg || '探针加载失败',
      font: { size: 'headline', weight: 'semibold' },
      textColor: red,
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
  const zoneBytes = d.zone_bytes_24h || 0;
  const plays = d.plays_today || {};
  const playsY = d.plays_yesterday || {};
  const updated = d.updated_at || '';
  const ok = err === 0;
  const statusColor = ok ? green : red;
  const statusText = ok ? '● 正常' : '● 错误 ' + err;

  const nodes = [
    { name: '守候', count: plays.shouhou || 0, y: playsY.shouhou || 0, color: cyan },
    { name: '折纸', count: plays.zhezhi || 0, y: playsY.zhezhi || 0, color: orange },
    { name: '步兵', count: plays.bubing || 0, y: playsY.bubing || 0, color: '#BF5AF2' },
  ];

  // 状态药丸：半透明底 + 彩色字
  const pill = {
    type: 'stack',
    direction: 'row',
    alignItems: 'center',
    padding: [3, 9],
    backgroundColor: ok ? '#30D1582E' : '#FF453A33',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ok ? '#30D15866' : '#FF453A80',
    children: [{
      type: 'text',
      text: statusText,
      font: { size: 'caption1', weight: 'bold' },
      textColor: statusColor,
      maxLines: 1,
    }],
  };

  // 标题行：橙色图标块 + 标题/域名 + 状态药丸
  const header = {
    type: 'stack',
    direction: 'row',
    alignItems: 'center',
    gap: 8,
    children: [
      {
        type: 'stack',
        direction: 'row',
        alignItems: 'center',
        padding: 5,
        backgroundColor: '#F6821F33',
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#F6821F59',
        children: [{
          type: 'image',
          src: 'sf-symbol:gauge.with.dots.needle.67percent',
          color: orange,
          width: 16,
          height: 16,
        }],
      },
      {
        type: 'stack',
        direction: 'column',
        gap: 0,
        children: [
          {
            type: 'text',
            text: 'CF 探针',
            font: { size: 'headline', weight: 'bold' },
            textColor: white,
            maxLines: 1,
          },
          {
            type: 'text',
            text: 'xing8.kdns.fr',
            font: { size: 'caption2' },
            textColor: faint,
            maxLines: 1,
          },
        ],
      },
      { type: 'spacer' },
      pill,
    ],
  };

  // 节点小卡片：▶ 图标 + 名称一行，播放次数大字
  const nodeCard = (n, showYesterday) => ({
    type: 'stack',
    direction: 'column',
    alignItems: 'center',
    gap: 1,
    flex: 1,
    padding: [7, 4],
    backgroundColor: '#FFFFFF14',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFFFFF26',
    children: [
      {
        type: 'stack',
        direction: 'row',
        alignItems: 'center',
        gap: 3,
        children: [
          {
            type: 'image',
            src: 'sf-symbol:play.fill',
            color: n.color,
            width: 9,
            height: 9,
          },
          {
            type: 'text',
            text: n.name,
            font: { size: 'caption1', weight: 'semibold' },
            textColor: soft,
            maxLines: 1,
          },
        ],
      },
      {
        type: 'text',
        text: String(n.count),
        font: { size: 'title3', weight: 'bold' },
        textColor: white,
        maxLines: 1,
      },
      ...(showYesterday ? [{
        type: 'text',
        text: '昨日 ' + n.y,
        font: { size: 'caption2' },
        textColor: faint,
        maxLines: 1,
      }] : []),
    ],
  });

  const nodesRow = (showYesterday) => ({
    type: 'stack',
    direction: 'row',
    gap: 8,
    children: nodes.map((n) => nodeCard(n, showYesterday)),
  });

  // 右侧小统计：标签 + 数字
  const miniStat = (label, value, color) => ({
    type: 'stack',
    direction: 'column',
    gap: 0,
    children: [
      {
        type: 'text',
        text: label,
        font: { size: 'caption2' },
        textColor: faint,
        maxLines: 1,
      },
      {
        type: 'text',
        text: value,
        font: { size: 'callout', weight: 'bold' },
        textColor: color || white,
        maxLines: 1,
      },
    ],
  });

  // 主数字行：左大数字，右两项小统计
  const mainRow = {
    type: 'stack',
    direction: 'row',
    alignItems: 'center',
    gap: 12,
    children: [
      {
        type: 'stack',
        direction: 'column',
        gap: 0,
        children: [
          {
            type: 'text',
            text: fmt(req),
            font: { size: 34, weight: 'heavy' },
            textColor: white,
            maxLines: 1,
            minScale: 0.6,
          },
          {
            type: 'text',
            text: 'Worker 24h 请求',
            font: { size: 'caption1' },
            textColor: soft,
            maxLines: 1,
          },
        ],
      },
      { type: 'spacer' },
      {
        type: 'stack',
        direction: 'column',
        gap: 6,
        children: [
          miniStat('域名请求', fmt(zoneReq), cyan),
          miniStat('域名流量', fmtBytes(zoneBytes), cyan),
        ],
      },
      {
        type: 'stack',
        direction: 'column',
        gap: 6,
        children: [
          miniStat('错误', String(err), statusColor),
          miniStat('今日播放', String(nodes.reduce((s, n) => s + n.count, 0)), orange),
        ],
      },
    ],
  };

  const base = {
    type: 'widget',
    url: PANEL_URL,
    backgroundImage: bgSvg,
    backgroundGradient: bgGrad,
    backgroundColor: '#0B1226',
    refreshAfter: refreshAfter,
  };

  // 锁屏圆形：只显示请求数（锁屏不吃背景色，字用系统色）
  if (ctx.widgetFamily === 'accessoryCircular') {
    return {
      type: 'widget',
      url: PANEL_URL,
      children: [{
        type: 'text',
        text: fmt(req),
        font: { size: 'title3', weight: 'bold' },
      }],
    };
  }
  // 锁屏矩形 / 内联：一行
  if (ctx.widgetFamily === 'accessoryRectangular' || ctx.widgetFamily === 'accessoryInline') {
    return {
      type: 'widget',
      url: PANEL_URL,
      children: [{
        type: 'text',
        text: 'CF探针 请求 ' + fmt(req) + ' · ' + (ok ? '正常' : '错误 ' + err),
        font: { size: 'headline', weight: 'semibold' },
      }],
    };
  }
  // 主屏幕小尺寸
  if (ctx.widgetFamily === 'systemSmall') {
    return {
      ...base,
      padding: 14,
      gap: 6,
      children: [
        header,
        { type: 'spacer' },
        {
          type: 'text',
          text: fmt(req),
          font: { size: 36, weight: 'heavy' },
          textColor: white,
          maxLines: 1,
          minScale: 0.6,
        },
        {
          type: 'text',
          text: 'Worker 24h 请求',
          font: { size: 'caption1' },
          textColor: soft,
          maxLines: 1,
        },
        { type: 'spacer' },
        {
          type: 'stack',
          direction: 'row',
          gap: 8,
          children: nodes.map((n) => ({
            type: 'stack',
            direction: 'row',
            alignItems: 'center',
            gap: 3,
            flex: 1,
            children: [
              {
                type: 'text',
                text: '●',
                font: { size: 8 },
                textColor: n.color,
              },
              {
                type: 'text',
                text: n.name + ' ' + n.count,
                font: { size: 'caption1', weight: 'semibold' },
                textColor: soft,
                maxLines: 1,
                minScale: 0.8,
              },
            ],
          })),
        },
      ],
    };
  }
  // 主屏幕大 / 超大：多一行更新时间和昨日播放
  if (ctx.widgetFamily === 'systemLarge' || ctx.widgetFamily === 'systemExtraLarge') {
    return {
      ...base,
      padding: 16,
      gap: 10,
      children: [
        header,
        { type: 'spacer' },
        mainRow,
        { type: 'spacer' },
        {
          type: 'text',
          text: '节点今日播放',
          font: { size: 'caption1', weight: 'semibold' },
          textColor: faint,
          maxLines: 1,
        },
        nodesRow(true),
        {
          type: 'text',
          text: '更新于 ' + updated + ' · 点开进面板',
          font: { size: 'caption2' },
          textColor: faint,
          maxLines: 1,
        },
      ],
    };
  }
  // 主屏幕中尺寸（默认）
  return {
    ...base,
    padding: 14,
    gap: 8,
    children: [
      header,
      mainRow,
      nodesRow(false),
    ],
  };
}
