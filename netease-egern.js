// 网易云云贝签到 · 独立版（2027-01-02 从 Paperclip 合集拆出）
// 为什么拆：合集版 eval 上游脚本 + 运行器排空收尾，2027-01-01 13:09/17:10、
// 2027-01-02 09:10 三次挂满被 Egern 强杀报超时（09:05 起跑 09:10 终止=300 秒，
// 与现行合集模块 timeout 240 对不上，手机上跑的仍是旧模块/旧脚本缓存）。
// 独立版不 eval 任何上游代码：七步接口自己写（接口与 eapi 加密源自
// MaYIHEI/paperclip netease.js，MIT），每请求 6 秒硬限时含读正文、直连绕代理，
// 整轮 70 秒截止、75 秒硬收尾，模块 timeout 90 在最外层。任何一步挂住都只丢
// 那一步，核心签到先跑先落盘，绝不等到平台强杀。
// 标记：通知标题带「独立版 v20270102d」，日志 [netease-standalone] v20270102d。
// CK：打开网易云进云贝中心自动抓 MUSIC_U；也会读合集旧存 netease_cookie。
// 抓到不再重复抓（同 token 跳过），失效才提示重抓。无刷新接口，如实标重抓。
const VER = "v20270102d";
const NAME = "网易云独立版 " + VER;
const ACC_KEY = "netease_egern_accounts_v1";
const LEGACY_KEY = "netease_cookie";       // 合集版旧存，兼容读
const DAILY_KEY = "netease_egern_daily_v1";
const STATUS_KEY = "netease_status";       // 写给合集汇总看
const API = "https://interface3.music.163.com/eapi/";
const UA = "NeteaseMusic 9.6.41/7870 (iPhone; iOS 27.0.1; zh_CN)";
const EAPI_KEY = "e82ckenh8dichen8";
const REQ_MS = 6000, OVERALL_MS = 70000, HARD_MS = 75000;
const LISTEN_TIMES = 10, SHARE_SONG_ID = 3451010797;
const GAMES = [
  { name: "刮刮乐", id: 4274502, source: "AD_INCOME_SCRATCH" },
  { name: "翻卡", id: 4268502, source: "AD_INCOME_RAFFLE_FLIP" },
  { name: "扭蛋", id: 4236504, source: "AD_INCOME_GASHAPON" },
];

function z2(n) { return String(n).padStart(2, "0"); }
function today() { const d = new Date(); return d.getFullYear() + "-" + z2(d.getMonth() + 1) + "-" + z2(d.getDate()); }
function nowHM() { const d = new Date(); return z2(d.getHours()) + ":" + z2(d.getMinutes()); }
function hdr(h, n) {
  if (h && typeof h.get === "function") { try { return String(h.get(n) || ""); } catch (e) {} }
  const k = Object.keys(h || {});
  for (let i = 0; i < k.length; i++) if (k[i].toLowerCase() === n) return String(h[k[i]] || "");
  return "";
}
function sGet(S, key) { try { const o = S.ctx.storage.getJSON(key); return o && typeof o === "object" ? o : null; } catch (e) { return null; } }
function sSet(S, key, val) { if (S.aborted) return; try { S.ctx.storage.setJSON(key, val); } catch (e) {} } // 硬超时后不再写数据
function notify(S, title, body) { try { S.ctx.notify({ title: title, body: body || "", sound: true, duration: 8 }); } catch (e) {} }
function finish(S, title, body) { if (S.finished) return false; S.finished = true; notify(S, title, body); return true; }
function left(S) { return S.deadline - Date.now(); }
function sleep(S, ms) {
  const t = Math.min(ms, Math.max(0, left(S) - 3000));
  return t > 0 ? new Promise(r => setTimeout(r, t)) : Promise.resolve();
}
function withTimeout(promise, ms, label) {
  if (!(ms > 0)) return Promise.reject(new Error(label + "超时"));
  let timer = null;
  const guard = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label + "超时")), ms); });
  return Promise.race([promise, guard]).then(
    v => { clearTimeout(timer); return v; },
    e => { clearTimeout(timer); throw e; });
}

// 账号：[{uid,name,token}]，先读独立版存，没有再读合集旧存
function loadAccounts(S) {
  let list = sGet(S, ACC_KEY);
  if (!Array.isArray(list) || !list.length) {
    try {
      const raw = S.ctx.storage.get(LEGACY_KEY) || "";
      const parsed = raw ? JSON.parse(raw) : null;
      list = Array.isArray(parsed) ? parsed : (raw ? [{ uid: 0, name: "", token: raw }] : []);
    } catch (e) { list = []; }
  }
  return (list || []).filter(a => a && a.token);
}
function saveAccounts(S, list) {
  if (S.aborted) return;
  sSet(S, ACC_KEY, list);
  try { S.ctx.storage.set(LEGACY_KEY, JSON.stringify(list)); } catch (e) {}
}

// eapi 请求：加密同上游，6 秒硬限时（含读正文）、直连；失败返回 null 不抛
async function api(S, cookie, path, data) {
  if (S.aborted || left(S) < 1500) return null;
  const text = JSON.stringify(data || {});
  const plain = path + "-36cd479b6b5-" + text + "-36cd479b6b5-" + md5Hex("nobody" + path + "use" + text + "md5forencrypt");
  const body = "params=" + aesEcbHex(plain, EAPI_KEY);
  const url = API + path.replace(/^\/api\//, "");
  const budget = Math.min(REQ_MS, left(S));
  const t0 = Date.now();
  try {
    const resp = await withTimeout((async () => S.ctx.http.post(url, {
      headers: { "content-type": "application/x-www-form-urlencoded", "cookie": cookie, "user-agent": UA },
      body: body, timeout: budget, redirect: "follow", policy: "DIRECT",
    }))(), budget, path);
    const rest = budget - (Date.now() - t0);
    if (rest <= 0) return null;
    const txt = resp && typeof resp.text === "function"
      ? await withTimeout((async () => resp.text())(), rest, path + "读正文")
      : String((resp && resp.body) || "");
    try { return JSON.parse(txt || "null"); } catch (e) { return null; }
  } catch (e) {
    console.log("[netease-standalone] " + VER + " " + path + " 失败 " + String((e && e.message) || e));
    return null;
  }
}
function failLine(name, r) {
  const why = !r ? "无响应/超时" : (r.message || ("code=" + r.code));
  return { line: "❌ " + name + ":" + why, undone: [name], gain: 0 };
}

async function doSign(S, cookie) {
  const r = await api(S, cookie, "/api/pointmall/user/sign");
  if (!r || r.code !== 200 || !r.data) return failLine("云贝签到", r);
  if (!r.data.sign) return { line: "✅ 云贝签到:今日已签", gain: 0 };
  return { line: "✅ 云贝签到:+" + r.data.yunbeiNum + " 云贝", gain: r.data.yunbeiNum || 0 };
}
async function doVipSign(S, cookie) {
  const r = await api(S, cookie, "/api/vip-center-bff/task/sign");
  if (!r || r.code !== 200) return failLine("VIP 签到", r);
  return { line: "✅ VIP 签到:成功", gain: 0 };
}
async function doListen(S, cookie) {
  const r = await api(S, cookie, "/api/ad/power/yunbei/distribution/list");
  if (!r || r.code !== 200 || !r.data) return failLine("听歌任务", r);
  const single = r.data.singleAmount || 0;
  let times = r.data.times || 0, gain = 0;
  while (times < LISTEN_TIMES && left(S) > 12000) {
    if (gain) await sleep(S, 1000);
    const c = await api(S, cookie, "/api/ad/power/yunbei/distribution/create", { yunbeiAmount: single });
    if (!c || c.code !== 200 || !c.data) break;
    times++; gain += single;
  }
  if (times < LISTEN_TIMES) return { line: "⚠️ 听歌任务:" + times + "/" + LISTEN_TIMES + (gain ? " +" + gain + " 云贝" : ""), gain: gain, undone: ["听歌任务"] };
  return { line: gain ? "✅ 听歌任务:+" + gain + " 云贝(" + times + "/" + LISTEN_TIMES + ")" : "✅ 听歌任务:已完成 " + times + "/" + LISTEN_TIMES, gain: gain };
}
async function doTasks(S, cookie) {
  const list = await api(S, cookie, "/api/usertool/task/list/all");
  if (!list || list.code !== 200 || !Array.isArray(list.data)) return failLine("每日任务", list);
  const want = list.data.filter(t => (t.actionType === 666 || t.actionType === 3100317) && !t.completed);
  for (const t of want) {
    if (left(S) < 10000) break;
    if (t.actionType === 666) await api(S, cookie, "/api/yunbei/click/task", { taskId: t.taskId, type: "feizhu", subAction: t.subAction || "", checkToken: "" });
    else await api(S, cookie, "/api/music/songshare/share/count/add", { songId: SHARE_SONG_ID });
  }
  const after = want.length ? await api(S, cookie, "/api/usertool/task/list/all") : list;
  const done = {};
  ((after && after.data) || []).forEach(t => { if (t.completed) done[t.taskId] = 1; });
  const lines = [], undone = [];
  let gain = 0;
  list.data.filter(t => t.actionType === 666 || t.actionType === 3100317).forEach(t => {
    if (t.completed) lines.push("✅ " + t.taskName + ":今日已完成");
    else if (done[t.taskId]) { lines.push("✅ " + t.taskName + ":+" + t.taskPoint + " 云贝"); gain += t.taskPoint || 0; }
    else { lines.push("⚠️ " + t.taskName + ":没完成，请在 App 里手动做"); undone.push(t.taskName); }
  });
  return { line: lines.length ? lines.join("\n") : "ℹ️ 每日任务:今天没有浏览/分享任务", gain: gain, undone: undone };
}
async function doRedPacket(S, cookie, uid) {
  const info = await api(S, cookie, "/api/ad/listening/coin/center/red/packet/info", { userId: uid });
  if (!info || info.code !== 200 || !info.data) return failLine("红包雨", info);
  const d = info.data;
  const top = (d.coinRank || []).reduce((a, b) => (b.amount > a.amount ? b : a), { rank: 0, amount: 0 });
  let played = 0, gain = 0;
  const cap = Math.min(3, d.remainingChance || 0);
  for (let i = 0; i < cap && d.hasChance && d.currentActivity && left(S) > 16000; i++) {
    const p = await api(S, cookie, "/api/ad/listening/coin/center/red/packet/play", { userId: uid, activityId: d.currentActivity });
    if (!p || p.code !== 200 || !p.data) break;
    await sleep(S, 5000);
    const g = await api(S, cookie, "/api/ad/right/direct/gain/form",
      { reqUid: p.data, userId: uid, source: 93, rightType: 6, bizParams: JSON.stringify({ rank: top.rank }) });
    played++;
    if (g && g.code === 200) gain += top.amount || 0;
  }
  const acts = d.activityInfo || [];
  const used = acts.reduce((a, x) => a + (x.usedCount || 0), 0) + played;
  const all = acts.reduce((a, x) => a + (x.count || 0), 0);
  const rain = all ? used + "/" + all : "";
  if (!played) return { line: "ℹ️ 红包雨:本时段次数已用完" + (rain ? "(今日 " + rain + ")" : ""), gain: 0, rain: rain };
  return { line: "✅ 红包雨:+" + gain + " 云贝(本时段 " + played + " 局，今日 " + rain + ")", gain: gain, rain: rain };
}
async function doGames(S, cookie) {
  const got = [];
  let gain = 0, draws = 0;
  for (const g of GAMES) {
    if (left(S) < 12000 || draws >= 3) break;
    const c = await api(S, cookie, "/api/middle/play/lottery/day/chance/get", { playId: g.id });
    let n = c && c.code === 200 && c.data ? (c.data.remainChance || 0) : 0;
    while (n-- > 0 && draws < 3 && left(S) > 10000) {
      if (got.length) await sleep(S, 1000);
      const r = await api(S, cookie, "/api/middle/play/do/lottery",
        { activityId: g.id, drawCount: 1, ext: JSON.stringify({ AD_COIN_CENTER_SOURCE: { sourceCode: g.source } }) });
      if (!r || r.code !== 200 || !r.data) break;
      draws++;
      const win = (r.data.drawPrizeInfoList || []).reduce((a, x) => a + (x.winCount || 0), 0);
      got.push(g.name + " +" + win);
      gain += win;
    }
  }
  if (!got.length) return { line: "ℹ️ 抽奖:今日免费次数已用完", gain: 0 };
  return { line: "✅ 抽奖:" + got.join(" · ") + " 云贝", gain: gain };
}
async function doReserve(S, cookie) {
  let info = await api(S, cookie, "/api/new/yunbei/activity/reserve/info");
  if (!info || info.code !== 200 || !info.data) return failLine("预约领云贝", info);
  const out = [];
  let gain = 0;
  if (info.data.type === "PREV_BOOKED_UNCLAIMED") {
    const amount = info.data.currentAmount || 0;
    const r = await api(S, cookie, "/api/new/yunbei/activity/reserve/reward/receive", { reqId: info.data.reqId });
    if (r && r.code === 200) { out.push("领取 +" + amount + " 云贝"); gain += amount; }
    else out.push("昨天的奖励没领到");
    info = await api(S, cookie, "/api/new/yunbei/activity/reserve/info");
    if (!info || !info.data) return { line: "⚠️ 预约领云贝:" + out.join(" · "), gain: gain };
  }
  if (info.data.type === "PREV_CLAIMED_NO_BOOKED" || info.data.type === "NO_PREV_NO_BOOK") {
    const r = await api(S, cookie, "/api/new/yunbei/activity/reserve/booked", { reqId: info.data.reqId });
    if (r && r.code === 200) out.push("已预约明天");
    else return { line: "⚠️ 预约领云贝:" + out.concat("预约明天失败").join(" · "), gain: gain, undone: ["预约"] };
  } else if (/BOOKED$/.test(info.data.type || "")) out.push("明天已预约");
  else out.push("状态 " + info.data.type);
  return { line: "✅ 预约领云贝:" + out.join(" · "), gain: gain };
}

// 每步落盘：被杀也留得下已完成步；同时写合集汇总看的 netease_status
function checkpoint(S, lines, gain, balance) {
  if (S.aborted) return; // 硬超时收尾后迟到的步不许再写 daily/status
  if (S.baseGain == null) {
    const daily = sGet(S, DAILY_KEY) || {};
    S.baseGain = daily.date === today() ? (daily.gain || 0) : 0;
    S.baseBalance = daily.date === today() ? (daily.balance != null ? daily.balance : null) : null;
  }
  // daily 带真实签到状态：云贝签到步成功/今日已签（或今天早些轮次已签）才算已签，
  // 只是今天跑过/落过盘不算，小组件按 signed 显示不假已签到。
  const prevDaily = sGet(S, DAILY_KEY) || {};
  const signed = lines.some(l => /云贝签到:(\+|今日已签)/.test(String(l)))
    || (prevDaily.date === today() && prevDaily.signed === true);
  const signFailed = lines.some(l => /云贝签到:/.test(String(l)) && /❌|失败|无响应/.test(String(l)));
  sSet(S, DAILY_KEY, {
    date: today(), ver: 1, signed: signed, status: signed ? "signed" : (signFailed ? "failed" : "pending"),
    gain: S.baseGain + (S.countedGain || 0),
    balance: balance != null ? balance : S.baseBalance,
    lastRun: nowHM(), lines: lines.slice(-9),
  });
  try {
    if (!S.aborted) S.ctx.storage.set(STATUS_KEY, JSON.stringify({
      v: 1, t: Date.now(), name: "网易云", s: signed ? "ok" : "fail",
      msg: ("独立版" + VER + " 进行中 +" + gain + "云贝").slice(0, 100),
      asset: balance != null ? "云贝 " + balance : undefined,
    }));
  } catch (e) {}
}

async function runAccount(S, a) {
  const cookie = "MUSIC_U=" + a.token;
  const acc = await api(S, cookie, "/api/nuser/account/get");
  if (!acc) return { s: "fail", why: "账号查询无响应/超时", lines: ["❌ 账号查询:无响应，稍后手动运行一次"], gain: 0 };
  if (!acc.account || acc.code === 301) return { s: "cookie", why: "登录已失效", lines: ["🚫 登录已失效，请打开网易云进云贝中心重新抓 CK"], gain: 0 };
  const uid = acc.account.id;
  let preBalance = null;
  const preHome = await api(S, cookie, "/api/pointmall/point/home/core");
  if (preHome && preHome.data && preHome.data.yunbeiBalance != null) preBalance = preHome.data.yunbeiBalance;
  const steps = [
    ["云贝签到", () => doSign(S, cookie)],
    ["VIP 签到", () => doVipSign(S, cookie)],
    ["听歌任务", () => doListen(S, cookie)],
    ["每日任务", () => doTasks(S, cookie)],
    ["红包雨", () => doRedPacket(S, cookie, uid)],
    ["抽奖", () => doGames(S, cookie)],
    ["预约领云贝", () => doReserve(S, cookie)],
  ];
  const lines = [], undone = [];
  let gain = 0;
  for (const pair of steps) {
    if (left(S) < 8000) { lines.push("⏭️ " + pair[0] + ":本轮时间不足，下个时段再跑"); undone.push(pair[0]); continue; }
    let r;
    try { r = await pair[1](); } catch (e) { r = { line: "❌ " + pair[0] + ":" + String((e && e.message) || e).slice(0, 60), undone: [pair[0]], gain: 0 }; }
    lines.push(r.line);
    gain += r.gain || 0;
    if (r.undone) undone.push.apply(undone, r.undone);
    S.countedGain = (S.prevGain || 0) + gain;
    checkpoint(S, lines, S.countedGain, null);
    if (S.finished || S.aborted) break;
  }
  let balance = null;
  if (left(S) > 8000) {
    const home = await api(S, cookie, "/api/pointmall/point/home/core");
    if (home && home.data && home.data.yunbeiBalance != null) balance = home.data.yunbeiBalance;
  }
  if (balance != null) lines.push("云贝余额 " + balance);
  return { s: "ok", signed: lines.some(l => /云贝签到:(\+|今日已签)/.test(String(l))), uid: uid, name: (acc.profile && acc.profile.nickname) || a.name || "", lines: lines, gain: gain, balance: balance, preBalance: preBalance, undone: undone };
}

async function run(S) {
  const list = loadAccounts(S);
  if (!list.length) {
    finish(S, NAME + " 未抓到 CK", "请打开网易云音乐 App 进「云贝中心」一次，自动抓取登录凭证");
    return "no_ck";
  }
  // 单账号顺序跑（多账号也顺序，整轮预算封顶，不叠跑）
  let totalGain = 0, lastBalance = null, firstPreBalance = null, allLines = [], anyOk = false, anyCookie = false, anySigned = false;
  const prevDaily = sGet(S, DAILY_KEY) || {};
  for (const a of list) {
    if (left(S) < 10000 && anyOk) break;
    S.prevGain = totalGain;
    const r = await runAccount(S, a);
    if (r.uid && (!a.uid || a.uid !== r.uid)) { a.uid = r.uid; a.name = r.name; saveAccounts(S, list); }
    allLines = allLines.concat(r.lines);
    totalGain += r.gain || 0;
    if (r.balance != null) lastBalance = r.balance;
    if (firstPreBalance == null && r.preBalance != null) firstPreBalance = r.preBalance;
    if (r.s === "ok") anyOk = true;
    if (r.signed) anySigned = true;
    if (r.s === "cookie") anyCookie = true;
    if (S.finished || S.aborted) return "aborted";
  }
  if (S.aborted) return "aborted"; // 硬超时后不再对账/落盘/写状态
  // 余额对账防重复累加: 本轮计入今日的云贝不超过余额实际涨幅。
  // 红包雨按最高档估算/任务重复计数等虚增, 在这里砍掉; 余额没涨就不累加。
  let creditedGain = totalGain;
  const balBefore = firstPreBalance != null ? firstPreBalance
    : (prevDaily.date === today() && prevDaily.balance != null ? prevDaily.balance : null);
  if (lastBalance != null && balBefore != null) {
    creditedGain = Math.max(0, Math.min(totalGain, lastBalance - balBefore));
    if (creditedGain !== totalGain)
      allLines.push("ℹ️ 今日获得已按余额对账:本轮实际 +" + creditedGain + " 云贝(估算 +" + totalGain + " 不重复累加)");
  }
  S.countedGain = creditedGain;
  checkpoint(S, allLines, creditedGain, lastBalance);
  const daily = sGet(S, DAILY_KEY) || {};
  const todayGain = (daily.date === today() ? (daily.gain || 0) : 0);
  const secs = Math.round((Date.now() - S.startTs) / 1000);
  const head = anyOk
    ? (creditedGain > 0 ? "本轮 +" + creditedGain + " 云贝 · 今日累计 +" + todayGain
      : (anySigned || daily.signed === true ? "今日已签 · 今日累计 +" + todayGain : "今日未签成 · 今日累计 +" + todayGain))
    : (anyCookie ? "登录已失效" : "本轮没跑成");
  finish(S, NAME + " " + head,
    allLines.join("\n") + "\n独立版 " + VER + " · 用时 " + secs + " 秒 · " + nowHM());
  try {
    if (!S.aborted) S.ctx.storage.set(STATUS_KEY, JSON.stringify({
      v: 1, t: Date.now(), name: "网易云",
      s: anyOk && (anySigned || daily.signed === true) ? "ok" : (anyCookie ? "cookie" : "fail"),
      msg: ("独立版" + VER + " 今日 +" + todayGain + "云贝").slice(0, 100),
      asset: lastBalance != null ? "云贝 " + lastBalance : undefined,
      gain: todayGain,
    }));
  } catch (e) {}
  return anyOk ? "ok" : "fail";
}

function capture(S, req) {
  const cookie = hdr(req && req.headers, "cookie");
  const m = cookie.match(/(?:^|[;,\s])MUSIC_U=([^;,\s]+)/);
  if (!m) return;
  const token = m[1];
  const list = loadAccounts(S);
  if (list.some(a => a.token === token)) return; // 抓到不再重复抓
  const had = list.length > 0;
  // 同机单账号为主：新 token 替换未验证/旧 token，多账号靠 uid 在签到时对齐
  const next = list.filter(a => a.uid).concat([{ uid: 0, name: "", token: token }]);
  saveAccounts(S, next);
  console.log("[netease-standalone] " + VER + " CK 已保存");
  if (!had) notify(S, NAME + " CK 获取成功", "登录凭证已自动保存，每天五个时段自动签到");
}

export default async function (ctx) {
  const S = { ctx: ctx, isCron: !!ctx.cron, finished: false, startTs: Date.now(), deadline: Date.now() + OVERALL_MS, countedGain: 0 };
  console.log("[netease-standalone] " + VER + " " + ((ctx.script && ctx.script.name) || ""));
  if (ctx.request) { try { capture(S, ctx.request); } catch (e) { console.log("[netease-standalone] 抓CK异常 " + e); } return undefined; }
  if (S.isCron) {
    // 每分钟醒来核对：到时段才跑（第一轮可填签到小时/分钟，默认 9:05，
    // 其余 13/17/21/23 点同分钟），同槽只跑一次，错过下一槽自动补
    let h0 = 9, m0 = 5;
    try {
      const eh = parseInt(ctx.env && ctx.env["签到小时"], 10), em = parseInt(ctx.env && ctx.env["签到分钟"], 10);
      if (eh >= 0 && eh <= 23) h0 = eh;
      if (em >= 0 && em <= 59) m0 = em;
    } catch (e) {}
    const n = new Date();
    const slots = Array.from(new Set([h0, 13, 17, 21, 23]));
    // 槽位错过 1-30 分钟补跑：找最近一个已到点且迟到不超过30分钟的槽位
    // （含跨午夜的昨槽），同槽只跑一次，超过30分钟不补等下一槽。
    let slotDate = null;
    for (const off of [0, -1]) for (const h of slots) {
      const cand = new Date(n.getFullYear(), n.getMonth(), n.getDate() + off, h, m0, 0, 0);
      const lateMs = n.getTime() - cand.getTime();
      if (lateMs >= 0 && lateMs <= 30 * 60 * 1000 && (!slotDate || cand > slotDate)) slotDate = cand;
    }
    if (!slotDate) return undefined;
    const slotKey = slotDate.getFullYear() + "-" + z2(slotDate.getMonth() + 1) + "-" + z2(slotDate.getDate())
      + " " + z2(slotDate.getHours()) + ":" + z2(m0);
    try {
      if (ctx.storage.get("netease_egern_last_slot") === slotKey) return undefined;
      ctx.storage.set("netease_egern_last_slot", slotKey);
    } catch (e) {}
  }
  try {
    await withTimeout(run(S), HARD_MS, "整体执行");
  } catch (e) {
    S.aborted = true; // 硬超时：迟到的异步步之后不许再写任何数据
    finish(S, NAME + " 已自动收尾", "本轮超时已收尾不挂死，下个时段自动再跑\n独立版 " + VER + " · " + nowHM());
  }
  return undefined;
}

// ─── eapi 加密（源自 MaYIHEI/paperclip netease.js，MIT；纯 JS AES-128-ECB + MD5）───

const _SB = [];
(function () {
    const p = [], l = [];
    let x = 1;
    for (let i = 0; i < 256; i++) {
        p[i] = x;
        x ^= (x << 1) ^ (x & 0x80 ? 0x11b : 0);
        p[i] &= 0xff;
    }
    for (let i = 0; i < 255; i++) l[p[i]] = i;
    let si = 0;
    for (let i = 0; i < 256; i++) {
        let xx = si ? p[255 - l[si]] : 0;
        let t = xx;
        for (let r = 0; r < 4; r++) {
            t = ((t << 1) | (t >>> 7)) & 0xff;
            xx ^= t;
        }
        xx = (xx ^ 0x63) & 0xff;
        _SB[si] = xx;
        si = si ? p[(l[si] + 1) % 255] : 1;
    }
})();
const _RCON = [1, 2, 4, 8, 16, 32, 64, 128, 27, 54];
function _xt(a) { return ((a << 1) ^ (a & 0x80 ? 0x11b : 0)) & 0xff; }
function _mul(a, b) {
    let r = 0;
    for (; b; b >>= 1) {
        if (b & 1) r ^= a;
        a = _xt(a);
    }
    return r;
}
function _keyExp(key) {
    const Nk = key.length / 4, Nr = Nk + 6, w = [];
    for (let i = 0; i < Nk; i++) w[i] = [key[4 * i], key[4 * i + 1], key[4 * i + 2], key[4 * i + 3]];
    for (let i = Nk; i < 4 * (Nr + 1); i++) {
        let t = w[i - 1].slice();
        if (i % Nk === 0) {
            t.push(t.shift());
            t = t.map((b) => _SB[b]);
            t[0] ^= _RCON[i / Nk - 1];
        } else if (Nk > 6 && i % Nk === 4) {
            t = t.map((b) => _SB[b]);
        }
        w[i] = w[i - Nk].map((b, j) => b ^ t[j]);
    }
    return { w, Nr };
}
function _enc(inp, ks) {
    let s = [[], [], [], []];
    for (let i = 0; i < 16; i++) s[i % 4][i >> 2] = inp[i];
    const ar = (k) => {
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) s[r][c] ^= k[c][r];
    };
    ar(ks.w.slice(0, 4));
    for (let rd = 1; rd < ks.Nr; rd++) {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = _SB[s[r][c]];
        for (let r = 1; r < 4; r++) {
            const row = s[r].slice();
            for (let c = 0; c < 4; c++) s[r][c] = row[(c + r) % 4];
        }
        for (let c = 0; c < 4; c++) {
            const a = [s[0][c], s[1][c], s[2][c], s[3][c]];
            s[0][c] = _mul(a[0], 2) ^ _mul(a[1], 3) ^ a[2] ^ a[3];
            s[1][c] = a[0] ^ _mul(a[1], 2) ^ _mul(a[2], 3) ^ a[3];
            s[2][c] = a[0] ^ a[1] ^ _mul(a[2], 2) ^ _mul(a[3], 3);
            s[3][c] = _mul(a[0], 3) ^ a[1] ^ a[2] ^ _mul(a[3], 2);
        }
        ar(ks.w.slice(4 * rd, 4 * rd + 4));
    }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) s[r][c] = _SB[s[r][c]];
    for (let r = 1; r < 4; r++) {
        const row = s[r].slice();
        for (let c = 0; c < 4; c++) s[r][c] = row[(c + r) % 4];
    }
    ar(ks.w.slice(4 * ks.Nr, 4 * ks.Nr + 4));
    const out = [];
    for (let i = 0; i < 16; i++) out[i] = s[i % 4][i >> 2];
    return out;
}
function utf8Bytes(str) {
    const out = [];
    const enc = encodeURIComponent(str);
    for (let i = 0; i < enc.length; i++) {
        if (enc[i] === "%") { out.push(parseInt(enc.substr(i + 1, 2), 16)); i += 2; }
        else out.push(enc.charCodeAt(i));
    }
    return out;
}
// AES-ECB + Pkcs7,key 为 UTF8 字符串,输出大写 hex
function aesEcbHex(plain, keyStr) {
    const ks = _keyExp(utf8Bytes(keyStr));
    const data = utf8Bytes(plain);
    const pad = 16 - (data.length % 16);
    for (let i = 0; i < pad; i++) data.push(pad);
    let hex = "";
    for (let i = 0; i < data.length; i += 16) for (const b of _enc(data.slice(i, i + 16), ks)) hex += b.toString(16).padStart(2, "0");
    return hex.toUpperCase();
}

function md5Hex(str) {
    const rol = (n, c) => (n << c) | (n >>> (32 - c));
    const s = [7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
        5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
        4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
        6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21];
    const K = [];
    for (let i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0;
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const m = utf8Bytes(str);
    const origLen = m.length;
    m.push(0x80);
    while (m.length % 64 !== 56) m.push(0);
    const bitLen = origLen * 8;
    for (let i = 0; i < 8; i++) m.push(Math.floor(bitLen / Math.pow(2, 8 * i)) & 0xff);
    for (let off = 0; off < m.length; off += 64) {
        const M = [];
        for (let i = 0; i < 16; i++)
            M[i] = (m[off + i * 4]) | (m[off + i * 4 + 1] << 8) | (m[off + i * 4 + 2] << 16) | (m[off + i * 4 + 3] << 24);
        let A = a0, B = b0, C = c0, D = d0;
        for (let i = 0; i < 64; i++) {
            let F, g;
            if (i < 16) { F = (B & C) | (~B & D); g = i; }
            else if (i < 32) { F = (D & B) | (~D & C); g = (5 * i + 1) % 16; }
            else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
            else { F = C ^ (B | ~D); g = (7 * i) % 16; }
            F = (F + A + K[i] + M[g]) >>> 0;
            A = D; D = C; C = B;
            B = (B + rol(F, s[i])) >>> 0;
        }
        a0 = (a0 + A) >>> 0; b0 = (b0 + B) >>> 0; c0 = (c0 + C) >>> 0; d0 = (d0 + D) >>> 0;
    }
    const hexLE = (n) => { let h = ""; for (let i = 0; i < 4; i++) h += ((n >>> (i * 8)) & 0xff).toString(16).padStart(2, "0"); return h; };
    return hexLE(a0) + hexLE(b0) + hexLE(c0) + hexLE(d0);
}

