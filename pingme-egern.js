// PingMe 每日签到与视频奖励（Egern 版）
// 移植自 ZenmoFeiShi/Qx pingme.js（2026-12-17 版，圈X脚本），功能与签名逻辑照搬，
// 仅把圈X API 换成 Egern 的 ctx：$request/$response -> ctx.request/ctx.response，
// $task.fetch -> ctx.http.get，$prefs -> ctx.storage，$notify -> ctx.notify。
// 差异：圈X默认 Proxy 策略在 Egern 无同名策略，改为不指定 policy 跟随规则分流，
// 被服务端拒(100008)后切 DIRECT 直连并记住，与原脚本兜底逻辑一致。
// 用法：装模块、开解密信任证书，打开 PingMe 进「我的」页抓 CK；每天随机3次签到+5次视频（时间每天真随机生成、不重样）。CK规则（2027-01-02 修复组B）：已有完整CK不覆盖，鉴权失效并自动刷新失败后打失效标记才允许重抓覆盖；过期自动调getProfile刷新并重试。
function MD5(string) {
  function RotateLeft(lValue, iShiftBits) { return (lValue << iShiftBits) | (lValue >>> (32 - iShiftBits)); }
  function AddUnsigned(lX, lY) {
    const lX4 = lX & 0x40000000, lY4 = lY & 0x40000000, lX8 = lX & 0x80000000, lY8 = lY & 0x80000000;
    const lResult = (lX & 0x3FFFFFFF) + (lY & 0x3FFFFFFF);
    if (lX4 & lY4) return lResult ^ 0x80000000 ^ lX8 ^ lY8;
    if (lX4 | lY4) return (lResult & 0x40000000) ? (lResult ^ 0xC0000000 ^ lX8 ^ lY8) : (lResult ^ 0x40000000 ^ lX8 ^ lY8);
    return lResult ^ lX8 ^ lY8;
  }
  function F(x, y, z) { return (x & y) | ((~x) & z); }
  function G(x, y, z) { return (x & z) | (y & (~z)); }
  function H(x, y, z) { return x ^ y ^ z; }
  function I(x, y, z) { return y ^ (x | (~z)); }
  function FF(a, b, c, d, x, s, ac) { a = AddUnsigned(a, AddUnsigned(AddUnsigned(F(b, c, d), x), ac)); return AddUnsigned(RotateLeft(a, s), b); }
  function GG(a, b, c, d, x, s, ac) { a = AddUnsigned(a, AddUnsigned(AddUnsigned(G(b, c, d), x), ac)); return AddUnsigned(RotateLeft(a, s), b); }
  function HH(a, b, c, d, x, s, ac) { a = AddUnsigned(a, AddUnsigned(AddUnsigned(H(b, c, d), x), ac)); return AddUnsigned(RotateLeft(a, s), b); }
  function II(a, b, c, d, x, s, ac) { a = AddUnsigned(a, AddUnsigned(AddUnsigned(I(b, c, d), x), ac)); return AddUnsigned(RotateLeft(a, s), b); }
  function ConvertToWordArray(str) {
    const lMessageLength = str.length;
    const lNumberOfWords_temp1 = lMessageLength + 8;
    const lNumberOfWords_temp2 = (lNumberOfWords_temp1 - (lNumberOfWords_temp1 % 64)) / 64;
    const lNumberOfWords = (lNumberOfWords_temp2 + 1) * 16;
    const lWordArray = Array(lNumberOfWords - 1).fill(0);
    let lBytePosition = 0, lByteCount = 0;
    while (lByteCount < lMessageLength) {
      const lWordCount = (lByteCount - (lByteCount % 4)) / 4;
      lBytePosition = (lByteCount % 4) * 8;
      lWordArray[lWordCount] |= str.charCodeAt(lByteCount) << lBytePosition;
      lByteCount++;
    }
    const lWordCount = (lByteCount - (lByteCount % 4)) / 4;
    lBytePosition = (lByteCount % 4) * 8;
    lWordArray[lWordCount] |= 0x80 << lBytePosition;
    lWordArray[lNumberOfWords - 2] = lMessageLength << 3;
    lWordArray[lNumberOfWords - 1] = lMessageLength >>> 29;
    return lWordArray;
  }
  function WordToHex(lValue) {
    let WordToHexValue = '';
    for (let lCount = 0; lCount <= 3; lCount++) {
      const lByte = (lValue >>> (lCount * 8)) & 255;
      const WordToHexValue_temp = '0' + lByte.toString(16);
      WordToHexValue += WordToHexValue_temp.substr(WordToHexValue_temp.length - 2, 2);
    }
    return WordToHexValue;
  }
  const x = ConvertToWordArray(string);
  let a = 0x67452301, b = 0xEFCDAB89, c = 0x98BADCFE, d = 0x10325476;
  const S11 = 7, S12 = 12, S13 = 17, S14 = 22, S21 = 5, S22 = 9, S23 = 14, S24 = 20;
  const S31 = 4, S32 = 11, S33 = 16, S34 = 23, S41 = 6, S42 = 10, S43 = 15, S44 = 21;
  for (let k = 0; k < x.length; k += 16) {
    const AA = a, BB = b, CC = c, DD = d;
    a = FF(a,b,c,d,x[k+0],S11,0xD76AA478); d = FF(d,a,b,c,x[k+1],S12,0xE8C7B756); c = FF(c,d,a,b,x[k+2],S13,0x242070DB); b = FF(b,c,d,a,x[k+3],S14,0xC1BDCEEE);
    a = FF(a,b,c,d,x[k+4],S11,0xF57C0FAF); d = FF(d,a,b,c,x[k+5],S12,0x4787C62A); c = FF(c,d,a,b,x[k+6],S13,0xA8304613); b = FF(b,c,d,a,x[k+7],S14,0xFD469501);
    a = FF(a,b,c,d,x[k+8],S11,0x698098D8); d = FF(d,a,b,c,x[k+9],S12,0x8B44F7AF); c = FF(c,d,a,b,x[k+10],S13,0xFFFF5BB1); b = FF(b,c,d,a,x[k+11],S14,0x895CD7BE);
    a = FF(a,b,c,d,x[k+12],S11,0x6B901122); d = FF(d,a,b,c,x[k+13],S12,0xFD987193); c = FF(c,d,a,b,x[k+14],S13,0xA679438E); b = FF(b,c,d,a,x[k+15],S14,0x49B40821);
    a = GG(a,b,c,d,x[k+1],S21,0xF61E2562); d = GG(d,a,b,c,x[k+6],S22,0xC040B340); c = GG(c,d,a,b,x[k+11],S23,0x265E5A51); b = GG(b,c,d,a,x[k+0],S24,0xE9B6C7AA);
    a = GG(a,b,c,d,x[k+5],S21,0xD62F105D); d = GG(d,a,b,c,x[k+10],S22,0x02441453); c = GG(c,d,a,b,x[k+15],S23,0xD8A1E681); b = GG(b,c,d,a,x[k+4],S24,0xE7D3FBC8);
    a = GG(a,b,c,d,x[k+9],S21,0x21E1CDE6); d = GG(d,a,b,c,x[k+14],S22,0xC33707D6); c = GG(c,d,a,b,x[k+3],S23,0xF4D50D87); b = GG(b,c,d,a,x[k+8],S24,0x455A14ED);
    a = GG(a,b,c,d,x[k+13],S21,0xA9E3E905); d = GG(d,a,b,c,x[k+2],S22,0xFCEFA3F8); c = GG(c,d,a,b,x[k+7],S23,0x676F02D9); b = GG(b,c,d,a,x[k+12],S24,0x8D2A4C8A);
    a = HH(a,b,c,d,x[k+5],S31,0xFFFA3942); d = HH(d,a,b,c,x[k+8],S32,0x8771F681); c = HH(c,d,a,b,x[k+11],S33,0x6D9D6122); b = HH(b,c,d,a,x[k+14],S34,0xFDE5380C);
    a = HH(a,b,c,d,x[k+1],S31,0xA4BEEA44); d = HH(d,a,b,c,x[k+4],S32,0x4BDECFA9); c = HH(c,d,a,b,x[k+7],S33,0xF6BB4B60); b = HH(b,c,d,a,x[k+10],S34,0xBEBFBC70);
    a = HH(a,b,c,d,x[k+13],S31,0x289B7EC6); d = HH(d,a,b,c,x[k+0],S32,0xEAA127FA); c = HH(c,d,a,b,x[k+3],S33,0xD4EF3085); b = HH(b,c,d,a,x[k+6],S34,0x04881D05);
    a = HH(a,b,c,d,x[k+9],S31,0xD9D4D039); d = HH(d,a,b,c,x[k+12],S32,0xE6DB99E5); c = HH(c,d,a,b,x[k+15],S33,0x1FA27CF8); b = HH(b,c,d,a,x[k+2],S34,0xC4AC5665);
    a = II(a,b,c,d,x[k+0],S41,0xF4292244); d = II(d,a,b,c,x[k+7],S42,0x432AFF97); c = II(c,d,a,b,x[k+14],S43,0xAB9423A7); b = II(b,c,d,a,x[k+5],S44,0xFC93A039);
    a = II(a,b,c,d,x[k+12],S41,0x655B59C3); d = II(d,a,b,c,x[k+3],S42,0x8F0CCC92); c = II(c,d,a,b,x[k+10],S43,0xFFEFF47D); b = II(b,c,d,a,x[k+1],S44,0x85845DD1);
    a = II(a,b,c,d,x[k+8],S41,0x6FA87E4F); d = II(d,a,b,c,x[k+15],S42,0xFE2CE6E0); c = II(c,d,a,b,x[k+6],S43,0xA3014314); b = II(b,c,d,a,x[k+13],S44,0x4E0811A1);
    a = II(a,b,c,d,x[k+4],S41,0xF7537E82); d = II(d,a,b,c,x[k+11],S42,0xBD3AF235); c = II(c,d,a,b,x[k+2],S43,0x2AD7D2BB); b = II(b,c,d,a,x[k+9],S44,0xEB86D391);
    a = AddUnsigned(a,AA); b = AddUnsigned(b,BB); c = AddUnsigned(c,CC); d = AddUnsigned(d,DD);
  }
  return (WordToHex(a) + WordToHex(b) + WordToHex(c) + WordToHex(d)).toLowerCase();
}

const PM_NAME = 'PingMe';
const PM_STORE = 'pingme_egern_accounts_v1';
const PM_INVITER = 'pingme_egern_inviter';
const PM_DAILY = 'pingme_egern_daily_v1'; // 小组件读：当天累计奖励
const PM_SECRET = '0fOiukQq7jXZV2GRi9LGlO';
const PM_HOST = 'https://api.pingmeapp.net/app/';
const PM_VIDEO_COUNT = 5;
// 收尾时限（2026-12-31 修超时）：单次请求（含读 body）最多 15 秒，整轮（含随机门等待）
// 最多 540 秒，都先于模块 timeout（600 秒）收尾并落账/通知；ctx.http 的 timeout 选项
// 不保证被平台兑现，必须自己 race。原逻辑随机门最长睡 375 秒 + 视频间隔最长 188 秒 +
// 9 个请求各 30 秒且 resp.text() 无上限，叠加鉴权重试整轮重跑，必然冲破模块时限被强杀，
// 强杀时通知和今日记录都来不及写。
const PM_REQ_TIMEOUT_MS = 15000;
const PM_TASK_DEADLINE_MS = 540000;
const PM_CAPTURE_TIMEOUT_MS = 6000; // 抓 CK/存邀请码模块 timeout 10 秒，读 body 先于它收尾
const PM_LOCK_KEY = 'pingme_egern_lock_v1';
const PM_LOCK_STALE_MS = 600000; // 超过视为上轮被强杀的残留锁，自动接管
const PM_RUN_STATE = 'pingme_egern_run_state_v1'; // 节流状态：今日轮次/成败时间/鉴权静默
let PM_DEADLINE_AT = 0;
let PM_DEADLINE_HIT = false;
let PM_ZOMBIE = false; // race 超时放弃了底层请求时置位，收尾不放锁防叠跑
function pmRemainingMs() { return PM_DEADLINE_AT ? PM_DEADLINE_AT - Date.now() : Infinity; }
function pmRace(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, rej) => {
    timer = setTimeout(() => { PM_ZOMBIE = true; rej(new Error(label + '超时（' + Math.max(1, Math.round(ms / 1000)) + '秒），提前收尾')); }, ms);
  });
  return Promise.race([Promise.resolve(promise), timeout]).then(
    v => { if (timer) clearTimeout(timer); return v; },
    e => { if (timer) clearTimeout(timer); throw e; });
}
// 运行锁：cron 与手动入口共用，防叠跑（原逻辑无锁，手动可与 cron 同时刷视频/重复记账）。
// storage 非原子操作，属尽力而为；锁带时间戳，残留锁过期自动接管，不会永久锁死。
function pmAcquireLock(ctx) {
  const now = Date.now();
  try {
    const cur = ctx.storage.getJSON(PM_LOCK_KEY);
    if (cur && cur.ts && now - Number(cur.ts) < PM_LOCK_STALE_MS) return null;
    const token = now + '-' + Math.random().toString(36).slice(2, 10);
    ctx.storage.setJSON(PM_LOCK_KEY, { ts: now, token });
    return token;
  } catch (_) { return 'nolock-' + now; }
}
function pmReleaseLock(ctx, token) {
  try {
    const cur = ctx.storage.getJSON(PM_LOCK_KEY);
    if (cur && cur.token === token) ctx.storage.setJSON(PM_LOCK_KEY, { ts: 0, token: '' });
  } catch (_) {}
}

function pmDecode(value) {
  try { return decodeURIComponent(String(value || '')); } catch (_) { return String(value || ''); }
}
function pmParse(text) {
  const result = {};
  String(text || '').split('&').forEach(pair => {
    if (!pair) return;
    const i = pair.indexOf('=');
    if (i > 0) result[pair.slice(0, i)] = pair.slice(i + 1);
  });
  return result;
}
function pmSignDate() {
  const d = new Date();
  const z = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}`;
}
function pmSigned(account, extra) {
  const p = {};
  Object.keys(account.raw).forEach(k => {
    if (k !== 'sign' && k !== 'signDate') p[k] = pmDecode(account.raw[k]);
  });
  Object.keys(extra || {}).forEach(k => { p[k] = extra[k]; });
  p.signDate = pmSignDate();
  const plain = Object.keys(p).sort().map(k => `${k}=${p[k]}`).join('&');
  p.sign = MD5(plain + PM_SECRET);
  return p;
}
function pmHeaders(account) {
  const h = {};
  Object.keys(account.headers || {}).forEach(k => {
    const lower = k.toLowerCase();
    if (['content-length', 'host', ':authority', ':method', ':path', ':scheme', 'cookie', 'accept-encoding'].indexOf(lower) < 0) h[k] = account.headers[k];
  });
  h.Host = 'api.pingmeapp.net';
  h.Accept = 'application/json';
  if (!h['User-Agent'] && !h['user-agent']) h['User-Agent'] = account.ua || 'PingMe/1.9.4 Alamofire/5.11.2';
  return h;
}
function pmError(err) {
  return (err && (err.error || err.message)) || String(err || '未知错误');
}
function pmNotify(ctx, title, body) {
  try { ctx.notify({ title: PM_NAME + ' ' + title, body: body || '', sound: true, duration: 8 }); } catch (_) {}
}
// 定时通知名额（2026-12-25 老板要求每天只弹一次；2027-01-02 修复组B拆分）：
// 成功名额与失败名额分开各每天一次——失败/无CK只占失败名额，不占成功名额，
// 后面轮次成功了还能弹成功通知（旧版共用一个名额，早上失败把名额占了、
// 下午成功反而静默）。换 v2 键：旧键可能已被今天的失败占掉，不再沿用。
// 手动运行不走此门、照常弹；抓 CK / 存邀请码通知不受影响。
const PM_NOTIFY_SUCCESS_DATE = 'pingme_egern_notify_success_v2';
const PM_NOTIFY_FAIL_DATE = 'pingme_egern_notify_fail_v2';
function pmClaimNotify(ctx, ok) {
  try {
    const now = new Date();
    const z = n => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
    const key = ok ? PM_NOTIFY_SUCCESS_DATE : PM_NOTIFY_FAIL_DATE;
    if (ctx.storage.get(key) === today) return false;
    ctx.storage.set(key, today);
    return true;
  } catch (_) { return true; } // 存储异常时宁可弹，别漏重要结果
}
function pmLoad(ctx) {
  try { return ctx.storage.getJSON(PM_STORE) || {}; } catch (_) { return {}; }
}
function pmSave(ctx, store) { ctx.storage.setJSON(PM_STORE, store); }
// CK 完整判定与失效标记（2027-01-02 修复组B）：已有完整 CK 时抓包一律不覆盖
// （完整/残缺请求、响应合并都一样），防 App 随手一次请求把好 CK 冲成残缺/旧值；
// 只有任务鉴权失效且自动刷新也失败、打上 ckInvalid 标记后，才允许重抓覆盖，
// 重抓成功或任务跑通即清标记。标记回写都重读最新存储只改标记字段，不整表回写。
function pmCkComplete(account) {
  return !!(account && account.raw && account.raw.callpin && account.raw.uniquedeviceid);
}
function pmMarkCkInvalid(ctx, id) {
  try {
    const fresh = pmLoad(ctx);
    if (fresh[id] && !fresh[id].ckInvalid) {
      fresh[id].ckInvalid = true;
      fresh[id].ckInvalidAt = Date.now();
      pmSave(ctx, fresh);
    }
  } catch (_) {}
}
function pmClearCkInvalid(ctx, id) {
  try {
    const fresh = pmLoad(ctx);
    if (fresh[id] && fresh[id].ckInvalid) {
      delete fresh[id].ckInvalid;
      delete fresh[id].ckInvalidAt;
      pmSave(ctx, fresh);
    }
  } catch (_) {}
}
function pmSleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
// 睡眠不许吃掉收尾预算：最多睡到离总时限还剩 reserveMs 为止
function pmSleepCapped(ms, reserveMs) {
  const left = pmRemainingMs() - (reserveMs || 30000);
  if (!(left > 0)) return Promise.resolve();
  return pmSleep(Math.min(ms, left));
}
function pmAccountId(raw) { return MD5((raw.callpin || '') + '|' + (raw.uniquedeviceid || '')).slice(0, 12); }
// 奖励金额解析（2027-01-01 修 +0）：上游实证 checkIn 返回里没有数值 bonus，
// 奖励只写在 bonusHint 文案里（如「签到成功，获得0.05 Coins」），旧版只认
// bonus/checkinbonus/videobonus 数值字段、兜底 before.checkinbonus 也常为空，
// 于是签到奖励永远记 0。videoBonus 返回 result.bonus 数值，这条是对的。
// 现在：数值字段（含嵌套 data/reward）优先，其次解析 bonusHint/hint 文案里的
// Coins 数，最后才用兜底；字段明确为 0 时不拿兜底冒充。
function pmHintAmount(result) {
  if (!result || typeof result !== 'object') return null;
  const texts = [result.bonusHint, result.hint, result.rewardHint, result.message]
    .filter(t => typeof t === 'string' && t);
  for (const t of texts) {
    const m = t.match(/(?:获得|奖励|到账|\+|＋)\s*(\d+(?:\.\d+)?)\s*(?:Coins?|金币|币)?/i)
      || t.match(/(\d+(?:\.\d+)?)\s*Coins?/i);
    if (m) return Number(m[1]);
  }
  return null;
}
function pmAmount(result, fallback) {
  const fields = ['bonus', 'checkinbonus', 'videobonus', 'rewardCoins', 'bonusCoins',
    'reward', 'coins', 'coin', 'amount', 'earnCoins', 'gained'];
  const scan = obj => {
    if (!obj || typeof obj !== 'object') return null;
    for (const k of fields) {
      if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '' && !isNaN(Number(obj[k]))) return Number(obj[k]);
    }
    for (const k of ['data', 'result']) {
      const v = scan(obj[k]);
      if (v !== null) return v;
    }
    if (obj.reward && typeof obj.reward === 'object') {
      const v = scan(obj.reward);
      if (v !== null) return v;
    }
    return null;
  };
  const numeric = scan(result);
  if (numeric !== null && numeric > 0) return numeric;
  const hint = pmHintAmount(result); // bonus为0时仍解析bonusHint,文案有奖励以文案为准
  if (hint !== null && hint > 0) return hint;
  if (numeric !== null) return numeric;
  if (hint !== null) return hint;
  return fallback;
}

async function pmRequest(ctx, account, path, extra) {
  const p = pmSigned(account, extra);
  const query = Object.keys(p).map(k => `${encodeURIComponent(k)}=${encodeURIComponent(p[k])}`).join('&');
  // 单请求预算取 15 秒与整轮剩余的较小值，请求和读 body 共用同一预算（含 text 限时）
  const budget = Math.min(PM_REQ_TIMEOUT_MS, pmRemainingMs() - 5000); // 预留5秒给落账/通知
  if (!(budget > 1000)) { PM_DEADLINE_HIT = true; throw new Error('任务总时限已到，提前收尾'); }
  const started = Date.now();
  const options = { headers: pmHeaders(account), timeout: budget, redirect: 'follow' };
  // 圈X版默认走 Proxy 策略、被拒(100008)切直连；Egern 没有同名策略，
  // 这里默认不指定 policy（跟随 Egern 规则分流），被拒后切 DIRECT 直连并记住。
  if (account.policy === 'direct') options.policy = 'DIRECT';
  const resp = await pmRace(ctx.http.get(PM_HOST + path + '?' + query, options), budget, '请求');
  const left = budget - (Date.now() - started);
  if (!(left > 0)) { PM_DEADLINE_HIT = true; throw new Error('读响应超时，提前收尾'); }
  const text = await pmRace(resp.text(), left, '读响应');
  let obj;
  try { obj = JSON.parse(text || '{}'); } catch (_) { throw new Error(`HTTP ${resp.status}，响应不是 JSON`); }
  if (resp.status !== 200) throw new Error(`HTTP ${resp.status}`);
  if (obj.retcode !== undefined && obj.retcode !== 0) {
    const error = new Error(obj.retmsg || '业务请求失败');
    error.code = obj.retcode;
    throw error;
  }
  return obj.result !== undefined ? obj.result : obj;
}

function pmSavePolicy(ctx, id, policy) {
  // 只回写 policy 一个字段：任务跑动期间抓 CK 脚本可能已更新账号，整表回写会把新 CK 冲掉
  try {
    const fresh = pmLoad(ctx);
    if (fresh[id]) { fresh[id].policy = policy; pmSave(ctx, fresh); }
  } catch (_) {}
}
async function pmBalance(ctx, id, account, store) {
  if (account.policy) return pmRequest(ctx, account, 'queryBalanceAndBonus');
  try {
    const result = await pmRequest(ctx, account, 'queryBalanceAndBonus');
    account.policy = 'rules';
    pmSavePolicy(ctx, id, 'rules');
    return result;
  } catch (e) {
    if (e.code !== 100008) throw e;
    account.policy = 'direct';
    const result = await pmRequest(ctx, account, 'queryBalanceAndBonus');
    pmSavePolicy(ctx, id, 'direct');
    return result;
  }
}



// ---- CK 自动刷新（2026-12-25 老板要求）----
// 上游无专用刷新接口、CK 里也没有 refresh_token：CK 是账号参数(callpin/uniquedeviceid/email等)，
// 签名每次现算。自动刷新三件套：
// ① 抓取范围扩到全部 /app/ 接口，App 任意请求都静默更新已存 CK，不必专门进「我的」页重抓；
// ② 每次任务先调 getProfile 保活会话，响应里若带新的 token/callpin 等字段自动合并存回；
// ③ 任务遇过期/登录失效错误，自动刷新一次并重试，刷新也失败才通知老板重新抓。
function pmIsAuthError(e) {
  if (!e || e.code === undefined || e.code === 100008) return false;
  if (e.code === 401 || e.code === 403) return true;
  return /过期|失效|登录|未登录|token|auth|session|unauthorized|invalid.*(pin|token|session)/i.test(pmError(e));
}
function pmMergeRefreshFields(account, result) {
  let changed = false;
  const scan = obj => {
    if (!obj || typeof obj !== 'object') return;
    Object.keys(obj).forEach(k => {
      const v = obj[k];
      if (typeof v === 'string' && v && /^(token|accessToken|refreshToken|callpin|sessionId|authToken)$/i.test(k)) {
        if (account.raw[k] !== v) { account.raw[k] = v; changed = true; }
      } else if (v && typeof v === 'object' && !Array.isArray(v)) scan(v);
    });
  };
  scan(result);
  return changed;
}
async function pmRefreshCK(ctx, id, account, store) {
  try {
    const beforeRaw = Object.assign({}, account.raw);
    const result = await pmRequest(ctx, account, 'getProfile');
    pmMergeRefreshFields(account, result);
    account.updatedAt = Date.now();
    // 只把刷新真正改动的字段合并回最新存储：整表/整 raw 回写会把任务期间
    // 抓到的新 CK 冲回旧值（2027-01-02 修复组B）。
    const fresh = pmLoad(ctx);
    if (fresh[id]) {
      Object.keys(account.raw).forEach(k => {
        if (account.raw[k] !== beforeRaw[k]) fresh[id].raw[k] = account.raw[k];
      });
      fresh[id].updatedAt = account.updatedAt;
      if (account.policy) fresh[id].policy = account.policy;
      delete fresh[id].ckInvalid; // getProfile 能通说明 CK 还活着，清失效标记
      delete fresh[id].ckInvalidAt;
      pmSave(ctx, fresh);
    }
    console.log('[pingme] CK 自动刷新成功：' + (account.label || id));
    return true;
  } catch (e) {
    console.log('[pingme] CK 自动刷新失败：' + pmError(e));
    return false;
  }
}

function pmToday() {
  const d = new Date();
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function pmYesterday() {
  const d = new Date(); d.setDate(d.getDate() - 1);
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
function pmDailyLoad(ctx) {
  const today = pmToday();
  let daily = null;
  try { daily = ctx.storage.getJSON(PM_DAILY); } catch (_) {}
  if (!daily || daily.date !== today) {
    // 跨天保留昨日余额作基线：今早先在 App 里领了奖励、脚本后跑时，
    // 今日获得只能靠「今早余额 - 昨日余额」补记（旧版跨天直接丢弃昨日记录，
    // 基线在抓到 CK 后才记，差值恒为 0）。
    const prev = (daily && daily.balance !== undefined && daily.balance !== null && !isNaN(Number(daily.balance)))
      ? { prevDate: daily.date, prevBalance: Number(daily.balance) } : { prevDate: '', prevBalance: null };
    daily = Object.assign({ date: today, checkin: 0, video: 0, total: 0, balance: null, updatedAt: '' }, prev);
  }
  return daily;
}
// extra: { balanceDelta, beforeBalance, checkinState, checkinReason, videoState, videoReason, videoOK }
// 今日获得口径：签到+视频实得金额为主；金额字段拿不到/少记时用余额差补记并标注
// （extraCoins），合计取两者较大值，绝不把已到账奖励显示成 +0。
function pmRecordDaily(ctx, checkinCoins, videoCoins, balance, extra) {
  const daily = pmDailyLoad(ctx);
  const ex = extra || {};
  const firstRunToday = !(Number(daily.runs) > 0);
  daily.checkin = Number(daily.checkin || 0) + (Number(checkinCoins) || 0);
  daily.video = Number(daily.video || 0) + (Number(videoCoins) || 0);
  if (ex.balanceDelta !== undefined && ex.balanceDelta !== null && !isNaN(Number(ex.balanceDelta))) {
    daily.balanceDeltaTotal = Number(daily.balanceDeltaTotal || 0) + Math.max(0, Number(ex.balanceDelta));
  }
  if (firstRunToday && daily.priorDelta === undefined) {
    // 首轮运行前已到账部分：昨日余额基线到本轮期初余额的正差额（封顶 5 Coins，
    // 超出多半是邀请/兑换等非签到变动，不冒充今日签到获得）
    let prior = 0;
    if (daily.prevDate === pmYesterday() && daily.prevBalance !== null && daily.prevBalance !== undefined
      && ex.beforeBalance !== undefined && ex.beforeBalance !== null && !isNaN(Number(ex.beforeBalance))) {
      const diff = Number(ex.beforeBalance) - Number(daily.prevBalance);
      if (diff > 0 && diff <= 5) prior = diff;
    }
    daily.priorDelta = prior;
  }
  const byAmount = daily.checkin + daily.video;
  const byBalance = Number(daily.balanceDeltaTotal || 0) + Number(daily.priorDelta || 0);
  daily.total = Math.max(byAmount, byBalance);
  daily.extraCoins = Math.max(0, daily.total - byAmount);
  if (balance !== undefined && balance !== null && !isNaN(Number(balance))) daily.balance = Number(balance);
  if (ex.checkinState) daily.checkinState = ex.checkinState;
  if (ex.checkinReason) daily.checkinReason = ex.checkinReason;
  if (ex.videoState) daily.videoState = ex.videoState;
  if (ex.videoReason) daily.videoReason = ex.videoReason;
  if (ex.videoOK !== undefined) daily.videoOK = Number(ex.videoOK) || 0;
  daily.runs = Number(daily.runs || 0) + 1;
  daily.ver = 2;
  const d = new Date();
  const z = n => String(n).padStart(2, '0');
  daily.updatedAt = `${daily.date} ${z(d.getHours())}:${z(d.getMinutes())}`;
  try { ctx.storage.setJSON(PM_DAILY, daily); } catch (_) {}
  return daily;
}
// 节流状态（与小组件日记录分开存，互不干扰）：
// cronRuns=今日已完成的随机轮次（上限3）；lastDoneAt=上轮完成时间（cron 两轮至少隔45分钟）；
// lastSuccessAt=上次成功时间（手动10分钟内不重复刷）；lastFailAt=上次失败时间（cron 失败后30分钟内不重试）；
// authBlockedUntil=鉴权刷新失败后的静默截止（cron 静默2小时，手动可立即重试，如刚重抓 CK）。
function pmRunStateLoad(ctx) {
  const today = pmToday();
  let st = null;
  try { st = ctx.storage.getJSON(PM_RUN_STATE); } catch (_) {}
  if (!st || st.date !== today) {
    st = { date: today, cronRuns: 0, lastDoneAt: 0, lastSuccessAt: 0, lastFailAt: 0, authBlockedUntil: 0, exhaustedAt: 0 };
  }
  return st;
}
function pmRunStateSave(ctx, st) { try { ctx.storage.setJSON(PM_RUN_STATE, st); } catch (_) {} }

async function pmExecute(ctx, id, account, store) {
  const label = account.label || id;
  const messages = [];
  // progress=本轮已领到的奖励；中途失败也把已领部分交回去落账，不再整轮作废（原逻辑最后一查
  // 余额挂住/失败时，已成功的签到和视频全部丢失且不记账，下轮还会重复刷）。
  const progress = { checkin: 0, video: 0, balance: null, exhausted: false,
    beforeBalance: null, balanceDelta: null, checkinState: '', checkinReason: '',
    videoState: '', videoReason: '', videoOK: 0 };
  const before = await pmBalance(ctx, id, account, store);
  progress.balance = before.balance;
  progress.beforeBalance = (before.balance === undefined || before.balance === null) ? null : Number(before.balance);
  progress.exhausted = !before.isallowcheckin && before.isallowvideobonus === false;
  messages.push(`出口：${account.policy === 'direct' ? '直连' : '规则分流'}`);
  messages.push(`余额：${before.balance} Coins`);
  let checkinCoins = 0;
  if (before.isallowcheckin) {
    try {
      const result = await pmRequest(ctx, account, 'checkIn');
      checkinCoins = Number(pmAmount(result, before.checkinbonus)) || 0;
      progress.checkin = checkinCoins;
      progress.checkinState = 'done';
      const hint = result && typeof result.bonusHint === 'string' ? result.bonusHint.replace(/\s+/g, ' ').trim() : '';
      progress.checkinReason = hint || (checkinCoins > 0 ? '' : '签到成功但接口未返回奖励金额，按余额差记');
      messages.push(`签到：成功，+${checkinCoins} Coins${hint ? '（' + hint + '）' : ''}`);
    } catch (e) {
      progress.checkinState = 'error';
      progress.checkinReason = pmError(e);
      if (pmIsAuthError(e)) { e.pmProgress = progress; throw e; } // 交上层刷新重试，不在失效 CK 上继续刷视频
      messages.push(`签到：${pmError(e)}`);
    }
  } else {
    progress.checkinState = 'already';
    progress.checkinReason = before.notallowcheckinreason || '今日已完成（本轮运行前已签）';
    messages.push(`签到：${progress.checkinReason}`);
  }
  let videoOK = 0;
  let videoCoins = 0;
  if (before.isallowvideobonus === false) {
    progress.videoState = 'notallow';
    progress.videoReason = before.notallowvideobonusreason || '当前不可领取';
    messages.push(`视频：${progress.videoReason}，跳过无效请求`);
  } else for (let i = 1; i <= PM_VIDEO_COUNT; i++) {
    if (pmRemainingMs() < 45000) { messages.push(`视频：接近任务时限，提前收尾（已完成 ${videoOK}/5）`); PM_DEADLINE_HIT = true; break; }
    try {
      const result = await pmRequest(ctx, account, 'videoBonus');
      const amount = Number(pmAmount(result, before.videobonus)) || 0;
      videoOK++;
      videoCoins += amount;
      progress.video = videoCoins;
      progress.videoOK = videoOK;
      messages.push(`视频 ${i}/5：+${amount} Coins`);
    } catch (e) {
      progress.videoState = 'error';
      progress.videoReason = pmError(e);
      if (pmIsAuthError(e)) { e.pmProgress = progress; throw e; }
      messages.push(`视频 ${i}/5：${pmError(e)}`);
      break;
    }
    if (i < PM_VIDEO_COUNT) await pmSleepCapped(18000 + Math.floor(Math.random() * 29000), 45000); // 视频间隔18~47秒随机，不吃收尾预算
  }
  if (!progress.videoState) {
    progress.videoState = videoOK > 0 ? 'done' : 'none';
    if (videoOK > 0 && !(videoCoins > 0)) progress.videoReason = '视频接口未返回奖励金额，按余额差记';
    else if (!videoOK) progress.videoReason = progress.videoReason || '本轮视频未领取成功';
  }
  messages.push(`视频合计：成功 ${videoOK}/5，+${videoCoins.toFixed(4)} Coins`);
  const code = ctx.storage.get(PM_INVITER) || '';
  if (before.canSetInviter && code && pmRemainingMs() > 30000) {
    try { await pmRequest(ctx, account, 'setInviter', { inviteCode: code }); messages.push('邀请码：回填成功'); }
    catch (e) { messages.push(`邀请码：${pmError(e)}`); }
  }
  // 最后一查余额只是锦上添花：失败/超时用期初余额+已领奖励估算，绝不拖垮整轮落账
  let finalBalance = Number(before.balance) + checkinCoins + videoCoins;
  if (pmRemainingMs() > 8000) {
    try {
      const after = await pmRequest(ctx, account, 'queryBalanceAndBonus');
      finalBalance = after.balance;
      const delta = Number(after.balance) - Number(before.balance);
      progress.balanceDelta = delta; // 落账时与金额字段对账，少记部分按余额差补记
      messages.push(`最新余额：${after.balance} Coins（${delta >= 0 ? '+' : ''}${delta.toFixed(4)}）`);
    } catch (e) {
      messages.push(`最新余额：查询失败（${pmError(e)}），按已领奖励估算 ${finalBalance.toFixed(4)} Coins`);
    }
  } else {
    PM_DEADLINE_HIT = true;
    messages.push(`最新余额：接近任务时限未查询，按已领奖励估算 ${finalBalance.toFixed(4)} Coins`);
  }
  progress.balance = finalBalance;
  return { text: `${label}\n${messages.join('\n')}`, checkin: checkinCoins, video: videoCoins, balance: finalBalance, exhausted: progress.exhausted, progress };
}

// 随机签到（2026-12-25 老板要求：每天3次、随机时间、每天不重样）：
// 每天第一次触发时生成当天3个随机时间点存本地（真随机，每天都不一样），
// cron 只负责每10分钟左右醒来核对：没到点直接退出（不发请求、不弹通知），
// 到点了再随机等一会儿才真正签到。手动运行不走随机门、立即执行。
// 2026-12-31 节流修正：①随机等待由最长375秒缩到5~65秒，不再吃掉整轮时限；
// ②到点先「认领」不直接记完成，任务真正跑完才记完成，被强杀/被节流延后时下个 cron
// 还能补跑这一轮（原逻辑先记完成再睡375秒，被杀就白白丢一轮）；
// ③晚间中途生成计划时按剩余时段缩减轮次（剩<2小时只跑1轮、<4小时跑2轮），
// 不再把3轮挤进深夜半小时连刷；窗口结束后不再补跑当天轮次。
const PM_PLAN = 'pingme_egern_random_plan_v1';
const PM_WINDOW_END_MIN = 1415; // 窗口结束 23:35（分钟）
function pmRandomGatePlan(now, ctx) {
  const z = n => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  let start = 380; // 窗口开始（分钟），可由模块参数签到小时/分钟改
  try { const h=parseInt(ctx&&ctx.env&&ctx.env['签到小时'],10), m=parseInt(ctx&&ctx.env&&ctx.env['签到分钟'],10);
    if (h>=0&&h<=23&&m>=0&&m<=59) start=h*60+m; } catch(_){}
  const end = PM_WINDOW_END_MIN;
  start = Math.min(start, end - 90); // 参数填到深夜也不让窗口倒挂
  if (nowMin > start) start = nowMin + 3; // 中途装上/开机：从现在起摊开
  const remaining = end - start;
  const slots = remaining >= 240 ? 3 : (remaining >= 120 ? 2 : 1);
  const seg = remaining / slots;
  const times = [];
  for (let i = 0; i < slots; i++) times.push(start + seg * i + seg * (0.12 + Math.random() * 0.76));
  return { date, times, done: times.map(() => false), claimed: times.map(() => 0) };
}
// 返回认领到的轮次下标；-1=没到点/今日已跑完/窗口已过（静默退出）；-2=随机门异常，直接执行不漏签
async function pmRandomGate(ctx) {
  try {
    const now = new Date();
    const z = n => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
    const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    if (nowMin > PM_WINDOW_END_MIN) return -1; // 窗口已过，今天不再补跑，避免深夜连刷
    let plan = null;
    try { plan = ctx.storage.getJSON(PM_PLAN); } catch (_) {}
    if (!plan || plan.date !== today || !Array.isArray(plan.times) || !plan.times.length || plan.times.length > 3) {
      plan = pmRandomGatePlan(now, ctx);
      ctx.storage.setJSON(PM_PLAN, plan);
      console.log('[pingme] 今日随机签到时间：' + plan.times.map(t => z(Math.floor(t / 60)) + ':' + z(Math.floor(t % 60))).join(' '));
    }
    if (!Array.isArray(plan.done)) plan.done = plan.times.map(() => false);
    if (!Array.isArray(plan.claimed)) plan.claimed = plan.times.map(() => 0);
    const idx = plan.done.findIndex(d => !d);
    if (idx < 0 || plan.times[idx] > nowMin) {
      // 旧版今日记录（无 ver、奖励原因没存）允许今天立刻补跑复查一次，
      // 不等下一个随机点、也不受今日轮次已跑完影响；复查过就不再放行。
      try {
        const daily = pmDailyLoad(ctx);
        const st = pmRunStateLoad(ctx);
        if (daily.date === today && (daily.updatedAt || daily.balance !== null) && !(Number(daily.ver) >= 2) && !st.recheckDone) return 3;
      } catch (_) {}
      return -1; // 没到点，静默退出
    }
    if (plan.claimed[idx] && Date.now() - Number(plan.claimed[idx]) < 12 * 60 * 1000) return -1; // 已被上一轮认领且未过期
    plan.claimed[idx] = Date.now();
    ctx.storage.setJSON(PM_PLAN, plan);
    await pmSleepCapped(5000 + Math.floor(Math.random() * 60000), 120000); // 随机等5~65秒，保留收尾预算
    return idx;
  } catch (e) {
    console.log('[pingme] 随机门异常，直接执行：' + pmError(e));
    return -2; // 随机门出问题也不能漏签到
  }
}
function pmRandomGateDone(ctx, idx) {
  if (idx === undefined || idx === null || idx < 0) return;
  try {
    const plan = ctx.storage.getJSON(PM_PLAN);
    if (plan && Array.isArray(plan.done) && idx < plan.done.length) {
      plan.done[idx] = true;
      if (Array.isArray(plan.claimed)) plan.claimed[idx] = 0;
      ctx.storage.setJSON(PM_PLAN, plan);
    }
  } catch (_) {}
}

// 返回 { attempted }：attempted=false 表示被节流延后（随机轮次不记完成，下个 cron 再补）；
// attempted=true 表示本轮已真正跑过（无论成败都记完成，靠失败节流控制重试节奏）。
async function pmTask(ctx, shouldNotify = true, isCron = false) {
  const now = Date.now();
  const st = pmRunStateLoad(ctx);
  // 旧版今日记录补跑复查：无 ver 的今日记录只存了 +0、没存原因，
  // 更新后允许绕过轮次/间隔节流复查一次（鉴权静默仍尊重，防刷失效 CK）。
  const dailyBefore = pmDailyLoad(ctx);
  const needRecheck = dailyBefore.date === pmToday() && (dailyBefore.updatedAt || dailyBefore.balance !== null)
    && !(Number(dailyBefore.ver) >= 2) && !st.recheckDone;
  if (isCron) {
    if (st.authBlockedUntil && now < st.authBlockedUntil) { console.log('[pingme] CK 鉴权静默中，延后本轮'); return { attempted: false }; }
    if (!needRecheck && st.cronRuns >= 3) { console.log('[pingme] 今日随机3轮已跑完，跳过'); return { attempted: true }; }
    if (!needRecheck && st.lastFailAt && now - st.lastFailAt < 30 * 60 * 1000) { console.log('[pingme] 上轮失败未满30分钟，延后本轮'); return { attempted: false }; }
    if (!needRecheck && st.lastDoneAt && now - st.lastDoneAt < 45 * 60 * 1000) { console.log('[pingme] 距上轮完成未满45分钟，延后本轮'); return { attempted: false }; }
  } else if (!needRecheck && st.lastSuccessAt && now - st.lastSuccessAt < 10 * 60 * 1000) {
    // 手动节流：10分钟内刚成功过就不再重复刷请求，直接报今日已得（防连点触发风控/重复记账）
    const daily = pmDailyLoad(ctx);
    pmNotify(ctx, '刚执行过，今日结果如下', `签到 +${daily.checkin} Coins\n视频 +${Number(daily.video).toFixed(4)} Coins\n余额 ${daily.balance === null ? '未知' : daily.balance + ' Coins'}\n10分钟后再手动执行可重新领取`);
    return { attempted: true };
  }
  const store = pmLoad(ctx);
  const ids = Object.keys(store);
  if (!ids.length) { if (isCron ? pmClaimNotify(ctx, false) : shouldNotify) pmNotify(ctx, '未抓到任何账号', '请打开 PingMe 进「我的」页等待余额加载完成触发抓包; 若已进过仍提示, 检查 MITM 包含为纯域名 api.pingmeapp.net'); return { attempted: true }; }
  const output = [];
  let sumCheckin = 0, sumVideo = 0, lastBalance = null, anyOk = false, anyFail = false, anyExhausted = false, authFailed = false;
  const agg = { balanceDelta: null, beforeBalance: null, checkinState: '', checkinReason: '', videoState: '', videoReason: '', videoOK: 0 };
  const mergeProg = prog => {
    if (!prog) return;
    if (prog.balanceDelta !== null && prog.balanceDelta !== undefined) agg.balanceDelta = Number(agg.balanceDelta || 0) + Number(prog.balanceDelta);
    if (agg.beforeBalance === null && prog.beforeBalance !== null && prog.beforeBalance !== undefined) agg.beforeBalance = prog.beforeBalance;
    if (prog.checkinState) agg.checkinState = prog.checkinState;
    if (prog.checkinReason) agg.checkinReason = prog.checkinReason;
    if (prog.videoState) agg.videoState = prog.videoState;
    if (prog.videoReason) agg.videoReason = prog.videoReason;
    agg.videoOK += Number(prog.videoOK) || 0;
  };
  for (let i = 0; i < ids.length; i++) {
    const account = store[ids[i]];
    if (i > 0 && pmRemainingMs() < 60000) { output.push(`${account.label || ids[i]}\n接近任务时限，本账号延后到下一轮`); PM_DEADLINE_HIT = true; break; }
    try {
      // 先用已存 CK 签到，成功不刷新（老板定，降低风控）；鉴权错误才刷新重试，
      // 且已领到奖励时不整轮重跑（防重复刷视频），只把已领部分落账。
      let r;
      try { r = await pmExecute(ctx, ids[i], account, store); }
      catch (e) {
        const prog = e && e.pmProgress;
        if (!pmIsAuthError(e)) throw e;
        if (prog && (prog.checkin > 0 || prog.video > 0)) {
          authFailed = true;
          pmMarkCkInvalid(ctx, ids[i]);
          r = { text: `${account.label || ids[i]}\n已领签到 +${prog.checkin} Coins、视频 +${Number(prog.video).toFixed(4)} Coins 后 CK 失效，请冷启动 PingMe 并重新进入「我的」页更新 CK`, checkin: prog.checkin, video: prog.video, balance: prog.balance, exhausted: prog.exhausted, progress: prog };
        } else if (pmRemainingMs() < 120000) {
          authFailed = true;
          throw e; // 剩余时限不够整轮重试，先收尾通知，下轮再刷
        } else {
          console.log('[pingme] CK 疑似过期，自动刷新后重试一次');
          if (!(await pmRefreshCK(ctx, ids[i], account, store))) { authFailed = true; throw e; }
          r = await pmExecute(ctx, ids[i], account, store);
        }
      }
      pmClearCkInvalid(ctx, ids[i]); // 本账号跑通，CK 有效，清失效标记
      output.push(r.text);
      sumCheckin += r.checkin || 0;
      sumVideo += r.video || 0;
      lastBalance = r.balance;
      mergeProg(r.progress);
      if (r.exhausted) anyExhausted = true;
      anyOk = true;
      // 部分成功不算全成功: 签到/视频任一出错即记失败,成功节流不生效
      if (r.progress&&(r.progress.checkinState==='error'||r.progress.videoState==='error')) anyFail = true;
    }
    catch (e) {
      anyFail = true;
      const prog = e && e.pmProgress;
      if (prog && (prog.checkin > 0 || prog.video > 0)) {
        sumCheckin += prog.checkin || 0;
        sumVideo += prog.video || 0;
        lastBalance = prog.balance;
        mergeProg(prog);
        anyOk = true;
      } else if (prog) mergeProg(prog);
      // 上游 1.0.1：网络失败（无业务 retcode）只报网络失败，不误提示更新 CK；
      // 只有服务端业务错误才提示重新抓 CK。
      if (pmIsAuthError(e)) { authFailed = true; pmMarkCkInvalid(ctx, ids[i]); } // 失效标记后才允许重抓覆盖
      if (e && e.code !== undefined) output.push(`${account.label || ids[i]}\n失败：${pmError(e)}\n自动刷新也失败，请冷启动 PingMe 并重新进入「我的」页更新 CK`);
      else output.push(`${account.label || ids[i]}\n网络失败：${pmError(e)}`);
    }
    if (i + 1 < ids.length) await pmSleepCapped(2000 + Math.floor(Math.random() * 4000), 60000);
  }
  // 无论成败先落账再通知：已领奖励不因后续失败丢失；节流状态同轮更新。
  // 全失败也落一笔 ver=2 记录存原因，小组件不再只显示一个 +0 让老板猜。
  if (anyOk || agg.checkinState || agg.videoState) pmRecordDaily(ctx, sumCheckin, sumVideo, lastBalance, agg);
  const doneAt = Date.now();
  if (needRecheck) st.recheckDone = true;
  if (isCron) st.cronRuns = Number(st.cronRuns || 0) + 1;
  st.lastDoneAt = doneAt;
  if (anyOk && !anyFail && !authFailed) { st.lastSuccessAt = doneAt; st.lastFailAt = 0; st.authBlockedUntil = 0; }
  else {
    st.lastFailAt = doneAt;
    if (authFailed) st.authBlockedUntil = doneAt + 2 * 60 * 60 * 1000; // 鉴权失败 cron 静默2小时，防反复刷失效 CK
  }
  if (anyExhausted) st.exhaustedAt = doneAt; // 今日签到+视频都不可领的时间（仅记录，随机轮次照常保留以防视频额度恢复）
  pmRunStateSave(ctx, st);
  // 有账号跑通（含部分成功）占成功名额；全失败只占失败名额，成功名额留给后面轮次
  if (isCron ? pmClaimNotify(ctx, anyOk) : shouldNotify) pmNotify(ctx, `执行完成（${ids.length} 个账号）`, output.join('\n——————\n'));
  else console.log('[pingme] 今日同类通知已弹过，本次静默完成');
  return { attempted: true };
}

function pmCaptureHeaders(request) {
  const headers = {};
  let ua = '';
  const src = request.headers;
  if (!src) return { headers, ua };
  const known = ['User-Agent', 'Accept', 'Accept-Language', 'Content-Type', 'Authorization', 'X-Requested-With'];
  known.forEach(k => {
    try {
      const v = typeof src.get === 'function' ? src.get(k) : src[k];
      if (v) headers[k] = v;
    } catch (_) {}
  });
  try {
    Object.keys(src).forEach(k => {
      const v = src[k];
      if (typeof v === 'string' && v) headers[k] = v;
    });
  } catch (_) {}
  ua = headers['User-Agent'] || headers['user-agent'] || '';
  return { headers, ua };
}

export default async function (ctx) {
  // 响应脚本：存邀请码（getInviteCode）
  if (ctx.response) {
    let text = '';
    try {
      text = await pmRace(ctx.response.text(), PM_CAPTURE_TIMEOUT_MS, '读响应');
      const obj = JSON.parse(text || '{}');
      // 响应里带新 token/callpin 等字段时自动合并进已存 CK（自动刷新）
      try {
        const store = pmLoad(ctx);
        const ids = Object.keys(store);
        const res = obj && obj.result;
        let target = null;
        if (res && (res.email || res.callpin)) target = ids.find(id => store[id].raw && ((res.email && pmDecode(store[id].raw.email) === res.email) || (res.callpin && store[id].raw.callpin === res.callpin)));
        if (!target && ids.length === 1) target = ids[0];
        if (target && pmCkComplete(store[target]) && !store[target].ckInvalid) {
          console.log('[pingme] 已有完整CK且未失效，响应字段不覆盖');
        } else if (target && pmMergeRefreshFields(store[target], res)) { store[target].updatedAt = Date.now(); pmSave(ctx, store); console.log('[pingme] CK 已从响应自动刷新'); }
      } catch (_) {}
      const code = obj && obj.result && obj.result.inviteCode;
      if (code && ctx.storage.get(PM_INVITER) !== code) {
        ctx.storage.set(PM_INVITER, String(code));
        pmNotify(ctx, '邀请码已保存', '允许绑定邀请人的账号会在任务中自动回填');
      }
    } catch (e) { console.log(`[PingMe] 邀请码解析失败：${pmError(e)}`); }
    if (text) {
      try { ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); } catch (_) {}
      return { status: ctx.response.status || 200, headers: ctx.response.headers, body: text };
    }
    return undefined;
  }
  // 请求脚本：抓 CK
  if (ctx.request) {
    let bodyText = '';
    try {
      const url = String(ctx.request.url || '');
      let raw = {};
      if (url.indexOf('?') >= 0) raw = pmParse(url.split('?')[1].split('#')[0]);
      if (!raw.callpin || !raw.uniquedeviceid) {
        // 参数可能拆在 query 与 body 两处: 合并再判, 别因缺一处整段丢弃误报未抓到
        try { bodyText = await pmRace(ctx.request.text(), PM_CAPTURE_TIMEOUT_MS, '读请求'); } catch (_) { bodyText = ''; }
        if (bodyText) { const fromBody = pmParse(bodyText); Object.keys(fromBody).forEach(k => { if (!raw[k]) raw[k] = fromBody[k]; }); }
      }
      if (!raw.callpin || !raw.uniquedeviceid) {
        // 抓取范围已扩到全部接口：参数不全的请求静默忽略；带 callpin 的把新字段合并进已存账号（自动刷新）
        if (raw.callpin) {
          const store0 = pmLoad(ctx);
          const hit = Object.keys(store0).find(id => store0[id].raw && store0[id].raw.callpin === raw.callpin);
          if (hit && pmCkComplete(store0[hit]) && !store0[hit].ckInvalid) {
            console.log('[pingme] 已有完整CK且未失效，残缺请求不覆盖');
          } else if (hit) {
            Object.keys(raw).forEach(k => { if (k !== 'sign' && k !== 'signDate' && raw[k]) store0[hit].raw[k] = raw[k]; });
            store0[hit].updatedAt = Date.now();
            pmSave(ctx, store0);
          }
        }
        if (bodyText) return { body: bodyText };
        return undefined;
      }
      const store = pmLoad(ctx);
      const id = pmAccountId(raw);
      const samePin = Object.keys(store).find(k => store[k].raw && store[k].raw.callpin === raw.callpin);
      const existing = store[id] || (samePin ? store[samePin] : null);
      if (existing && pmCkComplete(existing) && !existing.ckInvalid) {
        // 已有完整 CK 且未打失效标记：不覆盖、不弹通知，静默放行请求
        console.log('[pingme] 已有完整CK且未失效，抓包不覆盖');
        if (bodyText) return { body: bodyText };
        return undefined;
      }
      const captured = pmCaptureHeaders(ctx.request);
      const isNew = !existing;
      const wasInvalid = !!(existing && existing.ckInvalid);
      if (samePin && samePin !== id) delete store[samePin]; // 失效旧条目被新抓覆盖，不留双账号
      const policy = existing && existing.policy;
      store[id] = { raw, headers: captured.headers, ua: captured.ua, label: raw.email ? pmDecode(raw.email) : 'PingMe账号', updatedAt: Date.now() };
      if (policy) store[id].policy = policy;
      pmSave(ctx, store);
      if (isNew || wasInvalid) pmNotify(ctx, wasInvalid ? 'CK 已更新' : 'CK 已获取', `${store[id].label}\n账号数：${Object.keys(store).length}`); // 失效重抓弹一次确认，其余重复静默
    } catch (e) { pmNotify(ctx, 'CK 获取失败', pmError(e)); }
    if (bodyText) return { body: bodyText };
    return undefined;
  }
  // 定时 / 手动脚本：签到 + 视频奖励
  // 先拿锁再过随机门：手动占锁时 cron 不认领轮次，下个 cron 还能补跑，不白丢一轮。
  const lock = pmAcquireLock(ctx);
  if (!lock) {
    console.log('[pingme] 已有任务运行中，跳过本次' + (ctx.cron ? '（cron）' : '（手动）'));
    if (!ctx.cron) pmNotify(ctx, '正在运行', '上一轮还没结束，稍后再试');
    return undefined;
  }
  PM_DEADLINE_AT = Date.now() + PM_TASK_DEADLINE_MS;
  PM_DEADLINE_HIT = false;
  PM_ZOMBIE = false;
  let shouldNotify = true; // 手动照常弹
  let gateIdx = -1;
  try {
    if (ctx.cron) {
      gateIdx = await pmRandomGate(ctx);
      if (gateIdx === -1) return undefined; // 定时没到随机点，静默退出（finally 放锁）
      // 每天只弹一次的名额在 pmTask 真正通知时才认领，延后轮次不白占
    }
    // 整轮兜底 race：内部各步已限时，这里再兜一层，540秒必收尾、先于模块600秒 timeout
    const result = await pmRace(pmTask(ctx, shouldNotify, !!ctx.cron), Math.max(1000, pmRemainingMs()), '任务总时限');
    if (ctx.cron && result && result.attempted) pmRandomGateDone(ctx, gateIdx);
    // 被节流延后（attempted=false）不记完成，认领过期后下个 cron 补跑这一轮
  }
  catch (e) {
    if (/任务总时限超时/.test(pmError(e))) PM_DEADLINE_HIT = true;
    if (ctx.cron) pmRandomGateDone(ctx, gateIdx); // 已真正跑过并异常，记完成靠失败节流控制重试
    if (ctx.cron ? pmClaimNotify(ctx, false) : shouldNotify) pmNotify(ctx, '任务异常', pmError(e)); else console.log('[pingme] 任务异常（今日失败通知已弹过，静默）：' + pmError(e));
  }
  finally {
    PM_DEADLINE_AT = 0;
    // 总时限兜底触发说明底层可能还有僵尸请求在跑：不主动放锁，等锁过期自动接管，防叠跑
    if (!PM_ZOMBIE) pmReleaseLock(ctx, lock);
    else console.log('[pingme] 本轮触及时限收尾，保留运行锁至过期防叠跑');
  }
  return undefined;
}
