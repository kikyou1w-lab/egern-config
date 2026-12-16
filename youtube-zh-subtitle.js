// 油管字幕官方翻译成简体中文 — Egern http_request 脚本（v3）
// 拦截 www/m.youtube.com/api/timedtext 请求，给 URL 加油管官方自动翻译参数
// tlang=zh-Hans，让油管服务器翻好再返回；响应不读 body、直接透传。
// 好处：长视频几千条字幕也不在手机端逐条机翻，不超时、不报「载入字幕时发生错误」。
// 取舍：官方机翻质量一般，不如逐条润稿；旧机翻脚本保留为
// youtube-zh-subtitle-machine-backup.js 备用，模块默认走这条官方路线。
// 返回格式按 Egern 文档：Request 脚本 return { url } 改请求，不返回=透传。

export default async function (ctx) {
  try {
    const url = (ctx.request && ctx.request.url) || '';
    if (!url.includes('/api/timedtext')) return;

    // 本来就是中文字幕轨（lang=zh / zh-Hans / zh-Hant / zh-CN 等），不动
    const lang = (url.match(/[?&]lang=([^&#]+)/) || [])[1] || '';
    if (/^zh([_-]|$)/i.test(decodeURIComponent(lang))) return;

    const target = (ctx.env && ctx.env.TARGET_LANG) || 'zh-Hans';

    let newUrl;
    if (/[?&]tlang=[^&#]*/.test(url)) {
      // 已有 tlang（比如油管自带翻译选了别的语言），替换成目标语言
      newUrl = url.replace(/([?&]tlang=)[^&#]*/, '$1' + encodeURIComponent(target));
    } else if (url.includes('?')) {
      newUrl = url + '&tlang=' + encodeURIComponent(target);
    } else {
      newUrl = url + '?tlang=' + encodeURIComponent(target);
    }

    if (newUrl === url) return;
    return { url: newUrl };
  } catch (e) {
    return; // 出错透传原请求，字幕照常加载（原文）
  }
}
