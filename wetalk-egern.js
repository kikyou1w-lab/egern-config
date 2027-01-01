// WeTalk 每日签到与视频奖励（Egern 版）
// 移植自 ZenmoFeiShi/Qx wetalk.js v1.0.1（2026-12-22 版，圈X脚本），功能与签名逻辑照搬，
// 仅把圈X API 换成 Egern 的 ctx：$request/$response -> ctx.request/ctx.response，
// $task.fetch -> ctx.http.get，$prefs -> ctx.storage，$notify -> ctx.notify。
// 差异：圈X默认 Proxy 策略在 Egern 无同名策略，改为不指定 policy 跟随规则分流，
// 被服务端拒(100008)后切 DIRECT 直连并记住，与原脚本兜底逻辑一致。
// 用法：装模块、开解密信任证书，打开 WeTalk 进「我的」页抓 CK；每天随机3次签到+5次视频。CK自动刷新：首次抓一次，之后任意接口请求静默更新，过期自动调getProfile刷新并重试，失败才提示重抓。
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

const WT_NAME = 'WeTalk';
const WT_STORE = 'wetalk_egern_accounts_v1';
const WT_INVITER = 'wetalk_egern_inviter';
const WT_SECRET = '0fOiukQq7jXZV2GRi9LGlO';
const WT_HOST = 'https://api.wetalkapp.com/app/';
const WT_VIDEO_COUNT = 5;

function wtDecode(value) {
  try { return decodeURIComponent(String(value || '')); } catch (_) { return String(value || ''); }
}
function wtParse(text) {
  const result = {};
  String(text || '').split('&').forEach(pair => {
    if (!pair) return;
    const i = pair.indexOf('=');
    if (i > 0) result[pair.slice(0, i)] = pair.slice(i + 1);
  });
  return result;
}
function wtSignDate() {
  const d = new Date();
  const z = n => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())} ${z(d.getUTCHours())}:${z(d.getUTCMinutes())}:${z(d.getUTCSeconds())}`;
}
function wtSigned(account, extra) {
  const p = {};
  Object.keys(account.raw).forEach(k => {
    if (k !== 'sign' && k !== 'signDate') p[k] = wtDecode(account.raw[k]);
  });
  Object.keys(extra || {}).forEach(k => { p[k] = extra[k]; });
  p.signDate = wtSignDate();
  const plain = Object.keys(p).sort().map(k => `${k}=${p[k]}`).join('&');
  p.sign = MD5(plain + WT_SECRET);
  return p;
}
function wtHeaders(account) {
  const h = {};
  Object.keys(account.headers || {}).forEach(k => {
    const lower = k.toLowerCase();
    if (['content-length', 'host', ':authority', ':method', ':path', ':scheme', 'cookie', 'accept-encoding'].indexOf(lower) < 0) h[k] = account.headers[k];
  });
  h.Host = 'api.wetalkapp.com';
  h.Accept = 'application/json';
  if (!h['User-Agent'] && !h['user-agent']) h['User-Agent'] = account.ua || 'WeTalk/1.9.4 Alamofire/5.11.2';
  return h;
}
function wtError(err) {
  return (err && (err.error || err.message)) || String(err || '未知错误');
}
function wtNotify(ctx, title, body) {
  try { ctx.notify({ title: WT_NAME + ' ' + title, body: body || '', sound: true, duration: 8 }); } catch (_) {}
}
// 定时任务通知每天只弹一次（2026-12-25 老板要求）：当天第一次实际运行弹，后面静默，第二天重置。
// 手动运行不走此门、照常弹；抓 CK / 存邀请码通知不受影响。
const WT_NOTIFY_DATE = 'wetalk_egern_notify_date_v1';
function wtClaimDailyNotify(ctx) {
  try {
    const now = new Date();
    const z = n => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
    if (ctx.storage.get(WT_NOTIFY_DATE) === today) return false;
    ctx.storage.set(WT_NOTIFY_DATE, today);
    return true;
  } catch (_) { return true; } // 存储异常时宁可弹，别漏重要结果
}
function wtLoad(ctx) {
  try { return ctx.storage.getJSON(WT_STORE) || {}; } catch (_) { return {}; }
}
function wtSave(ctx, store) { ctx.storage.setJSON(WT_STORE, store); }
function wtSleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
// 整轮时限(2027-01-01 补残留): 随机等待+视频间隔+请求叠加曾无总预算,
// 现在整轮540秒先于模块600收尾, 睡眠与单请求都按剩余预算封顶。
let WT_DEADLINE_AT = 0;
function wtRemainingMs() { return WT_DEADLINE_AT ? WT_DEADLINE_AT - Date.now() : Infinity; }
function wtSleepCapped(ms, reserveMs) {
  const left = wtRemainingMs() - (reserveMs || 30000);
  if (!(left > 0)) return Promise.resolve();
  return wtSleep(Math.min(ms, left));
}
function wtAccountId(raw) { return MD5((raw.callpin || '') + '|' + (raw.uniquedeviceid || '')).slice(0, 12); }
function wtAmount(result, fallback) {
  // bonus为0时仍解析bonusHint文案(同PingMe实证:奖励只写在文案里)
  const hint=(()=>{ if(!result||typeof result!=='object')return null;
    for(const t of [result.bonusHint,result.hint,result.rewardHint,result.message]){
      if(typeof t!=='string'||!t)continue;
      const m=t.match(/(?:获得|奖励|到账|\+|＋)\s*(\d+(?:\.\d+)?)\s*(?:Coins?|金币|币)?/i)||t.match(/(\d+(?:\.\d+)?)\s*Coins?/i);
      if(m)return Number(m[1]); } return null; })();
  if (result && result.bonus !== undefined && Number(result.bonus)>0) return result.bonus;
  if (hint!==null&&hint>0) return hint;
  if (result && result.bonus !== undefined) return result.bonus;
  if (result && result.checkinbonus !== undefined) return result.checkinbonus;
  if (result && result.videobonus !== undefined) return result.videobonus;
  return fallback;
}
// 全入口运行锁(审计): cron+手动共用,TTL620秒(>整轮540),token校验释放;
// 先拿锁再过随机门,被锁定时不耗随机名额;总时限僵尸时不放锁等TTL接管。
const WT_LOCK='wetalk_egern_run_lock_v1';
function wtAcquireLock(ctx){
  const now=Date.now();
  try{ const cur=ctx.storage.getJSON(WT_LOCK);
    if(cur&&cur.ts&&now-cur.ts<620000) return '';
    const token=now+'-'+Math.random().toString(36).slice(2,10);
    ctx.storage.setJSON(WT_LOCK,{ts:now,token});
    const back=ctx.storage.getJSON(WT_LOCK);
    return back&&back.token===token?token:'';
  }catch(_){ return 'nolock-'+now; }
}
function wtReleaseLock(ctx,token){
  if(!token)return;
  try{ const cur=ctx.storage.getJSON(WT_LOCK);
    if(cur&&cur.token===token) ctx.storage.setJSON(WT_LOCK,{ts:0,token:''}); }catch(_){}
}

async function wtRequest(ctx, account, path, extra) {
  const p = wtSigned(account, extra);
  const query = Object.keys(p).map(k => `${encodeURIComponent(k)}=${encodeURIComponent(p[k])}`).join('&');
  const options = { headers: wtHeaders(account), timeout: 30000, redirect: 'follow' };
  // 圈X版默认走 Proxy 策略、被拒(100008)切直连；Egern 没有同名策略，
  // 这里默认不指定 policy（跟随 Egern 规则分流），被拒后切 DIRECT 直连并记住。
  if (account.policy === 'direct') options.policy = 'DIRECT';
  // 2027-01-01 修 resp 未定义: resp 原先只在 race 内层作用域, 外层引用必抛
  // Can't find variable: resp, 网络正常也误报失败。状态码提到外层。
  const budget = Math.max(1000, Math.min(15000, wtRemainingMs() - 5000));
  let status = 0, text = '';
  let raceTimer = null;
  try {
    text = await Promise.race([(async()=>{const resp=await ctx.http.get(WT_HOST + path + '?' + query, options);status=resp.status;return await resp.text();})(),
      new Promise((_,rej)=>{ raceTimer=setTimeout(()=>rej(new Error('请求超时')),budget); })]);
  } finally { if (raceTimer) clearTimeout(raceTimer); }
  let obj;
  try { obj = JSON.parse(text || '{}'); } catch (_) { throw new Error(`HTTP ${status}，响应不是 JSON`); }
  if (status !== 200) throw new Error(`HTTP ${status}`);
  if (obj.retcode !== undefined && obj.retcode !== 0) {
    const error = new Error(obj.retmsg || '业务请求失败');
    error.code = obj.retcode;
    throw error;
  }
  return obj.result !== undefined ? obj.result : obj;
}

async function wtBalance(ctx, id, account, store) {
  if (account.policy) return wtRequest(ctx, account, 'queryBalanceAndBonus');
  try {
    const result = await wtRequest(ctx, account, 'queryBalanceAndBonus');
    account.policy = 'rules';
    store[id].policy = 'rules';
    wtSave(ctx, store);
    return result;
  } catch (e) {
    if (e.code !== 100008) throw e;
    account.policy = 'direct';
    const result = await wtRequest(ctx, account, 'queryBalanceAndBonus');
    store[id].policy = 'direct';
    wtSave(ctx, store);
    return result;
  }
}




// ---- CK 自动刷新（2026-12-25 老板要求）----
// 上游无专用刷新接口、CK 里也没有 refresh_token：CK 是账号参数(callpin/uniquedeviceid/email等)，
// 签名每次现算。自动刷新三件套：
// ① 抓取范围扩到全部 /app/ 接口，App 任意请求都静默更新已存 CK，不必专门进「我的」页重抓；
// ② 每次任务先调 getProfile 保活会话，响应里若带新的 token/callpin 等字段自动合并存回；
// ③ 任务遇过期/登录失效错误，自动刷新一次并重试，刷新也失败才通知老板重新抓。
function wtIsAuthError(e) {
  if (!e || e.code === undefined || e.code === 100008) return false;
  if (e.code === 401 || e.code === 403) return true;
  return /过期|失效|登录|未登录|token|auth|session|unauthorized|invalid.*(pin|token|session)/i.test(wtError(e));
}
function wtMergeRefreshFields(account, result) {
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
async function wtRefreshCK(ctx, id, account, store) {
  try {
    const result = await wtRequest(ctx, account, 'getProfile');
    wtMergeRefreshFields(account, result);
    account.updatedAt = Date.now();
    store[id] = account;
    wtSave(ctx, store);
    console.log('[wetalk] CK 自动刷新成功：' + (account.label || id));
    return true;
  } catch (e) {
    console.log('[wetalk] CK 自动刷新失败：' + wtError(e));
    return false;
  }
}

async function wtExecute(ctx, id, account, store) {
  const label = account.label || id;
  const messages = [];
  const before = await wtBalance(ctx, id, account, store);
  messages.push(`出口：${account.policy === 'direct' ? '直连' : '规则分流'}`);
  messages.push(`余额：${before.balance} Coins`);
  let checkinCoins = 0;
  if (before.isallowcheckin) {
    try {
      const result = await wtRequest(ctx, account, 'checkIn');
      checkinCoins = Number(wtAmount(result, before.checkinbonus)) || 0;
      wtSaveDaily(ctx, checkinCoins, 0, null); // 增量落盘:中途失败已领部分不漏记
      messages.push(`签到：成功，+${checkinCoins} Coins`);
    } catch (e) { messages.push(`签到：${wtError(e)}`); }
  } else messages.push(`签到：${before.notallowcheckinreason || '今日已完成'}`);
  let videoOK = 0;
  let videoCoins = 0;
  if (before.isallowvideobonus === false) {
    messages.push(`视频：${before.notallowvideobonusreason || '当前不可领取，跳过无效请求'}`);
  } else for (let i = 1; i <= WT_VIDEO_COUNT; i++) {
    try {
      const result = await wtRequest(ctx, account, 'videoBonus');
      const amount = Number(wtAmount(result, before.videobonus)) || 0;
      videoOK++;
      videoCoins += amount;
      wtSaveDaily(ctx, 0, amount, null); // 每视频增量落盘
      messages.push(`视频 ${i}/5：+${amount} Coins`);
    } catch (e) {
      messages.push(`视频 ${i}/5：${wtError(e)}`);
      break;
    }
    if (i < WT_VIDEO_COUNT) await wtSleepCapped(18000 + Math.floor(Math.random() * 29000), 60000); // 视频间隔18~47秒随机
  }
  messages.push(`视频合计：成功 ${videoOK}/5，+${videoCoins.toFixed(4)} Coins`);
  const code = ctx.storage.get(WT_INVITER) || '';
  if (before.canSetInviter && code) {
    try { await wtRequest(ctx, account, 'setInviter', { inviteCode: code }); messages.push('邀请码：回填成功'); }
    catch (e) { messages.push(`邀请码：${wtError(e)}`); }
  }
  const after = await wtRequest(ctx, account, 'queryBalanceAndBonus');
  const delta = Number(after.balance) - Number(before.balance);
  messages.push(`最新余额：${after.balance} Coins（${delta >= 0 ? '+' : ''}${delta.toFixed(4)}）`);
  wtSaveDaily(ctx, 0, 0, after.balance);
  return { text: `${label}\n${messages.join('\n')}`, checkin: checkinCoins, video: videoCoins, balance: after.balance };
}

// 随机签到（2026-12-25 老板要求：每天3次、随机时间、每天不重样）：
// 每天第一次触发时生成当天3个随机时间点存本地（真随机，每天都不一样），
// cron 只负责每10分钟左右醒来核对：没到点直接退出（不发请求、不弹通知），
// 到点了再随机等一会儿才真正签到。手动运行不走随机门、立即执行。
const WT_PLAN = 'wetalk_egern_random_plan_v1';
function wtRandomGatePlan(now, ctx) {
  const z = n => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  let start = 407; // 窗口开始（分钟），可由模块参数签到小时/分钟改
  try { const h=parseInt(ctx&&ctx.env&&ctx.env['签到小时'],10), m=parseInt(ctx&&ctx.env&&ctx.env['签到分钟'],10);
    if (h>=0&&h<=23&&m>=0&&m<=59) start=h*60+m; } catch(_){}
  const end = 1422; // 窗口结束（分钟）
  if (nowMin > start) start = Math.min(nowMin + 3, end - 30); // 中途装上/开机：剩余时段内摊开3次
  const seg = (end - start) / 3;
  const times = [];
  for (let i = 0; i < 3; i++) times.push(start + seg * i + seg * (0.12 + Math.random() * 0.76));
  return { date, times, done: times.map(() => false) };
}
async function wtRandomGate(ctx) {
  try {
    const now = new Date();
    const z = n => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${z(now.getMonth() + 1)}-${z(now.getDate())}`;
    let plan = null;
    try { plan = ctx.storage.getJSON(WT_PLAN); } catch (_) {}
    if (!plan || plan.date !== today || !Array.isArray(plan.times) || plan.times.length !== 3) {
      plan = wtRandomGatePlan(now, ctx);
      ctx.storage.setJSON(WT_PLAN, plan);
      console.log('[wetalk] 今日随机签到时间：' + plan.times.map(t => z(Math.floor(t / 60)) + ':' + z(Math.floor(t % 60))).join(' '));
    }
    const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    const idx = plan.done.findIndex(d => !d);
    if (idx < 0 || plan.times[idx] > nowMin) return false; // 没到点，静默退出
    plan.done[idx] = true; // 先记账防重复触发，再随机等一会儿
    ctx.storage.setJSON(WT_PLAN, plan);
    await wtSleepCapped(25000 + Math.floor(Math.random() * 215000), 180000); // 随机等25~240秒,给任务留180秒
    return true;
  } catch (e) {
    console.log('[wetalk] 随机门异常，直接执行：' + wtError(e));
    return true; // 随机门出问题也不能漏签到
  }
}


// 小组件数据：当天累计奖励写入 storage，wetalk-widget.js 读同一 key
const WT_DAILY = 'wetalk_egern_daily_v1';
function wtSaveDaily(ctx, checkinCoins, videoCoins, balance) {
  const t = new Date(); const z = n => String(n).padStart(2,'0');
  const today = `${t.getFullYear()}-${z(t.getMonth()+1)}-${z(t.getDate())}`;
  let daily = null; try { daily = ctx.storage.getJSON(WT_DAILY); } catch(_){}
  if (!daily || daily.date !== today) daily = { date: today, checkin:0, video:0, total:0, balance:null, updatedAt:'' };
  daily.checkin = Number(daily.checkin||0) + (Number(checkinCoins)||0);
  daily.video = Number(daily.video||0) + (Number(videoCoins)||0);
  daily.total = daily.checkin + daily.video;
  if (balance !== undefined && balance !== null && !isNaN(Number(balance))) daily.balance = Number(balance);
  daily.updatedAt = `${today} ${z(t.getHours())}:${z(t.getMinutes())}`;
  try { ctx.storage.setJSON(WT_DAILY, daily); } catch(_){}
}

async function wtTask(ctx, isCron = false) {
  const store = wtLoad(ctx);
  const ids = Object.keys(store);
  if (!ids.length) { if (!isCron||wtClaimDailyNotify(ctx)) wtNotify(ctx, '需要先获取 CK', '打开 WeTalk 进「我的」页，等待余额加载完成'); return; }
  const output = []; let anyOk=false;
  for (let i = 0; i < ids.length; i++) {
    const account = store[ids[i]];
    try {
      // 先用已存 CK 签到，成功不刷新（老板定，降低风控）；鉴权错误才刷新重试
      let r;
      try { r = await wtExecute(ctx, ids[i], account, store); }
      catch (e) {
        if (!wtIsAuthError(e)) throw e;
        console.log('[wetalk] CK 疑似过期，自动刷新后重试一次');
        if (!(await wtRefreshCK(ctx, ids[i], account, store))) throw e;
        r = await wtExecute(ctx, ids[i], account, store);
      }
      anyOk=true; // 今日获得已在 wtExecute 内增量落盘,这里不再整轮记账防双记
      output.push(r.text);
    }
    catch (e) { if (e && e.code !== undefined) output.push(`${account.label || ids[i]}\n失败：${wtError(e)}\n自动刷新也失败，请冷启动 WeTalk 并重新进入「我的」页更新 CK`); else output.push(`${account.label || ids[i]}\n网络失败：${wtError(e)}`); }
    if (i + 1 < ids.length) await wtSleep(2000 + Math.floor(Math.random() * 4000));
  }
  // 通知名额成功后才占(审计): 全失败不占名额,后面轮次成功还能弹;手动照常弹
  if (!isCron) wtNotify(ctx, `执行完成（${ids.length} 个账号）`, output.join('\n——————\n'));
  else if (anyOk&&wtClaimDailyNotify(ctx)) wtNotify(ctx, `执行完成（${ids.length} 个账号）`, output.join('\n——————\n'));
  else console.log('[wetalk] 本轮未占通知名额(全失败或今日已弹),静默完成');
}

function wtCaptureHeaders(request) {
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
      text = await Promise.race([ctx.response.text(),new Promise(r=>setTimeout(()=>r(''),6000))]);
      const obj = JSON.parse(text || '{}');
      // 响应里带新 token/callpin 等字段时自动合并进已存 CK（自动刷新）
      try {
        const store = wtLoad(ctx);
        const ids = Object.keys(store);
        const res = obj && obj.result;
        let target = null;
        if (res && (res.email || res.callpin)) target = ids.find(id => store[id].raw && ((res.email && wtDecode(store[id].raw.email) === res.email) || (res.callpin && store[id].raw.callpin === res.callpin)));
        if (!target && ids.length === 1) target = ids[0];
        if (target && wtMergeRefreshFields(store[target], res)) { store[target].updatedAt = Date.now(); wtSave(ctx, store); console.log('[wetalk] CK 已从响应自动刷新'); }
      } catch (_) {}
      const code = obj && obj.result && obj.result.inviteCode;
      if (code && ctx.storage.get(WT_INVITER) !== code) {
        ctx.storage.set(WT_INVITER, String(code));
        wtNotify(ctx, '邀请码已保存', '允许绑定邀请人的账号会在任务中自动回填');
      }
    } catch (e) { console.log(`[WeTalk] 邀请码解析失败：${wtError(e)}`); }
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
      if (url.indexOf('?') >= 0) raw = wtParse(url.split('?')[1].split('#')[0]);
      if (!raw.callpin) {
        try { bodyText = await Promise.race([ctx.request.text(),new Promise(r=>setTimeout(()=>r(''),6000))]); } catch (_) { bodyText = ''; }
        if (bodyText) raw = wtParse(bodyText);
      }
      if (!raw.callpin || !raw.uniquedeviceid || !raw.email) {
        // 抓取范围已扩到全部接口：参数不全的请求静默忽略；带 callpin 的把新字段合并进已存账号（自动刷新）
        if (raw.callpin) {
          const store0 = wtLoad(ctx);
          const hit = Object.keys(store0).find(id => store0[id].raw && store0[id].raw.callpin === raw.callpin);
          if (hit) {
            Object.keys(raw).forEach(k => { if (k !== 'sign' && k !== 'signDate' && raw[k]) store0[hit].raw[k] = raw[k]; });
            store0[hit].updatedAt = Date.now();
            wtSave(ctx, store0);
          }
        }
        if (bodyText) return { body: bodyText };
        return undefined;
      }
      const captured = wtCaptureHeaders(ctx.request);
      const store = wtLoad(ctx);
      const id = wtAccountId(raw);
      const isNew = !store[id];
      const policy = store[id] && store[id].policy;
      store[id] = { raw, headers: captured.headers, ua: captured.ua, label: wtDecode(raw.email), updatedAt: Date.now() };
      if (policy) store[id].policy = policy;
      wtSave(ctx, store);
      if (isNew) wtNotify(ctx, 'CK 已获取', `${store[id].label}\n账号数：${Object.keys(store).length}`); // 重复更新静默，不弹通知防刷屏
    } catch (e) { wtNotify(ctx, 'CK 获取失败', wtError(e)); }
    if (bodyText) return { body: bodyText };
    return undefined;
  }
  // 定时 / 手动脚本：签到 + 视频奖励
  // 先拿全入口锁再过随机门: 被锁定时不耗随机名额,下个cron还能补跑
  const lock=wtAcquireLock(ctx);
  if(!lock){ console.log('[wetalk] 已有任务运行中,跳过本次'+(ctx.cron?'(cron)':'(手动)'));
    if(!ctx.cron) wtNotify(ctx,'正在运行','上一轮还没结束,稍后再试'); return undefined; }
  WT_DEADLINE_AT = Date.now() + 540000;
  let zombie=false;
  try {
    if (ctx.cron) {
      if (!(await wtRandomGate(ctx))) return undefined; // 定时没到随机点，静默退出(finally放锁)
    }
    let raceTimer = null;
    try {
      await Promise.race([wtTask(ctx, !!ctx.cron),
        new Promise((_, rej) => { raceTimer = setTimeout(() => rej(new Error('任务总时限超时，提前收尾')), Math.max(1000, wtRemainingMs())); })]);
    } finally { if (raceTimer) clearTimeout(raceTimer); }
  }
  catch (e) { if(/任务总时限超时/.test(wtError(e))) zombie=true;
    if (!ctx.cron) wtNotify(ctx, '任务异常', wtError(e));
    else console.log('[wetalk] 任务异常(不占通知名额,静默)：' + wtError(e)); }
  finally { WT_DEADLINE_AT = 0; if(!zombie) wtReleaseLock(ctx,lock); }
  return undefined;
}
