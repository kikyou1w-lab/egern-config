// FurryBox 余额小组件 — Egern generic 脚本（深色渐变仪表盘风，与 CF 探针同一风格）
// 数据：每天凌晨签到任务更新后，写进公开仓库 kikyou1w-lab/egern-config 里的 furrybox-balance.json，
// 小组件从 raw.githubusercontent 拉这个文件（公开文件，只有余额/域名/到期信息，没有账号密码）。
// 数据地址：https://raw.githubusercontent.com/kikyou1w-lab/egern-config/main/furrybox-balance.json
// 外观：深蓝渐变底 + 橙/青光晕（内联 SVG 背景），白色余额大字，状态药丸（永久绿字），
// 域名/到期/签到半透明小卡片。没有系统级模糊接口，光晕和半透明卡片是模拟出来的。
// 字号保持原版大小不缩小：小尺寸余额 largeTitle、标签 subheadline，中大尺寸标题 headline、
// 域名与更新行 subheadline。

export default async function(ctx) {
  const API = 'https://raw.githubusercontent.com/kikyou1w-lab/egern-config/main/furrybox-balance.json';
  const refreshAfter = new Date(Date.now() + 1 * 60 * 60 * 1000).toISOString();
  const WALLET_URL = 'https://my.furry.box/wallet';

  // 背景：深蓝对角渐变 + 右上橙色光晕 + 左下青色光晕 + 顶部细高光线（与探针一致）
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

  const fail = (msg) => ({
    type: 'widget',
    backgroundImage: bgSvg,
    backgroundGradient: bgGrad,
    backgroundColor: '#0B1226',
    padding: 16,
    children: [{
      type: 'text',
      text: msg || '余额加载失败',
      font: { size: 'headline', weight: 'semibold' },
      textColor: red,
    }],
  });

  let d;
  try {
    const resp = await ctx.http.get(API);
    d = await resp.json();
  } catch (e) {
    return fail('余额加载失败');
  }
  if (!d || typeof d.balance !== 'number') return fail('余额加载失败');

  const balance = d.balance;
  const date = d.date || '';
  const domain = d.domain || 'xing.xwx.me';
  const expires = d.domain_expires || '';
  const updatedAt = d.updated_at || '';
  // date 是 YYYY-MM-DD，只显示月-日；updated_at 取 HH:MM
  const shortDate = date.length >= 10 ? date.slice(5) : date;
  const shortTime = updatedAt.length >= 16 ? updatedAt.slice(11, 16) : '';
  const isPermanent = expires === '永久';
  const pillText = isPermanent ? '● 永久' : '● ' + (expires || '未知');
  const pillColor = isPermanent ? green : orange;

  // 状态药丸：半透明底 + 彩色字
  const pill = {
    type: 'stack',
    direction: 'row',
    alignItems: 'center',
    padding: [3, 9],
    backgroundColor: isPermanent ? '#30D1582E' : '#FFA9402E',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: isPermanent ? '#30D15866' : '#FFA94066',
    children: [{
      type: 'text',
      text: pillText,
      font: { size: 'caption1', weight: 'bold' },
      textColor: pillColor,
      maxLines: 1,
    }],
  };

  // 标题行：橙色钱包图标块 + 标题/域名 + 状态药丸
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
          src: 'sf-symbol:wallet.pass.fill',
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
            text: 'FurryBox 余额',
            font: { size: 'headline', weight: 'bold' },
            textColor: white,
            maxLines: 1,
          },
          {
            type: 'text',
            text: domain,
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

  // 主数字行：左余额大字，右两项小统计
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
            type: 'stack',
            direction: 'row',
            alignItems: 'center',
            gap: 6,
            children: [
              {
                type: 'text',
                text: String(balance),
                font: { size: 40, weight: 'heavy' },
                textColor: white,
                maxLines: 1,
                minScale: 0.6,
              },
              {
                type: 'text',
                text: 'boxes',
                font: { size: 'subheadline', weight: 'semibold' },
                textColor: orange,
                maxLines: 1,
              },
            ],
          },
          {
            type: 'text',
            text: '当前余额',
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
          miniStat('每日签到', '+5', green),
          miniStat('更新', shortDate + (shortTime ? ' ' + shortTime : ''), cyan),
        ],
      },
    ],
  };

  // 信息小卡片：图标 + 标签一行，值大字
  const infoCard = (icon, label, value, color, valueSize) => ({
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
            src: 'sf-symbol:' + icon,
            color: color,
            width: 9,
            height: 9,
          },
          {
            type: 'text',
            text: label,
            font: { size: 'caption1', weight: 'semibold' },
            textColor: soft,
            maxLines: 1,
          },
        ],
      },
      {
        type: 'text',
        text: value,
        font: { size: valueSize || 'title3', weight: 'bold' },
        textColor: white,
        maxLines: 1,
        minScale: 0.7,
      },
    ],
  });

  const cardsRow = {
    type: 'stack',
    direction: 'row',
    gap: 8,
    children: [
      infoCard('globe', '域名', domain, cyan, 'subheadline'),
      infoCard('infinity', '到期', expires || '未知', green),
      infoCard('checkmark.seal.fill', '每日签到', '+5', orange),
    ],
  };

  const base = {
    type: 'widget',
    url: WALLET_URL,
    backgroundImage: bgSvg,
    backgroundGradient: bgGrad,
    backgroundColor: '#0B1226',
    refreshAfter: refreshAfter,
  };

  // 锁屏小尺寸：只显示余额数字（锁屏不吃背景色，字用系统色，字号同原版）
  if (ctx.widgetFamily === 'accessoryCircular') {
    return {
      type: 'widget',
      url: WALLET_URL,
      children: [{
        type: 'text',
        text: String(balance),
        font: { size: 'title2', weight: 'bold' },
      }],
    };
  }
  // 锁屏矩形：一行
  if (ctx.widgetFamily === 'accessoryRectangular') {
    return {
      type: 'widget',
      url: WALLET_URL,
      children: [{
        type: 'text',
        text: 'FurryBox ' + balance + ' boxes',
        font: { size: 'headline', weight: 'semibold' },
      }],
    };
  }
  // 锁屏内联：一行短字
  if (ctx.widgetFamily === 'accessoryInline') {
    return {
      type: 'widget',
      url: WALLET_URL,
      children: [{
        type: 'text',
        text: 'FurryBox ' + balance,
        font: { size: 'body', weight: 'medium' },
      }],
    };
  }
  // 主屏幕小尺寸（字号同原版：标题 subheadline、余额 largeTitle、单位 subheadline）
  if (ctx.widgetFamily === 'systemSmall') {
    return {
      ...base,
      padding: 14,
      gap: 6,
      children: [
        {
          type: 'stack',
          direction: 'row',
          alignItems: 'center',
          gap: 6,
          children: [
            {
              type: 'image',
              src: 'sf-symbol:wallet.pass.fill',
              color: orange,
              width: 15,
              height: 15,
            },
            {
              type: 'text',
              text: 'FurryBox',
              font: { size: 'subheadline', weight: 'semibold' },
              textColor: soft,
              maxLines: 1,
            },
            { type: 'spacer' },
            pill,
          ],
        },
        { type: 'spacer' },
        {
          type: 'text',
          text: String(balance),
          font: { size: 'largeTitle', weight: 'bold' },
          textColor: white,
          maxLines: 1,
          minScale: 0.6,
        },
        {
          type: 'text',
          text: 'boxes',
          font: { size: 'subheadline', weight: 'semibold' },
          textColor: orange,
          maxLines: 1,
        },
        { type: 'spacer' },
        {
          type: 'text',
          text: domain + ' · ' + (expires || '未知'),
          font: { size: 'subheadline', weight: 'semibold' },
          textColor: cyan,
          maxLines: 1,
          minScale: 0.8,
        },
        {
          type: 'text',
          text: '更新于 ' + shortDate,
          font: { size: 'caption1' },
          textColor: soft,
          maxLines: 1,
        },
      ],
    };
  }
  // 主屏幕大 / 超大：多一行更新时间说明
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
          text: '域名 ' + domain + '  到期 ' + expires,
          font: { size: 'subheadline' },
          textColor: white,
          maxLines: 1,
        },
        cardsRow,
        {
          type: 'text',
          text: '每天签到 +5，更新于 ' + shortDate + (shortTime ? ' ' + shortTime : '') + ' · 点开进钱包',
          font: { size: 'subheadline' },
          textColor: soft,
          maxLines: 1,
          minScale: 0.8,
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
      cardsRow,
    ],
  };
}
