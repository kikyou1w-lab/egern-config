// 拼多多打卡（Egern 版）
// 移植自 ZenmoFeiShi/Qx pdddk.js v1.0.0（2026-12-19 版，圈X脚本），功能照搬，
// 仅把圈X API 换成 Egern 的 ctx：$request -> ctx.request，$task.fetch -> ctx.http.post，
// $prefs -> ctx.storage，$notify -> ctx.notify。CK 通知只首次弹、重复更新静默。
// 用法：装模块、开解密信任证书，打开拼多多进百亿补贴会员打卡页抓 CK；每天 8:18 自动打卡，抽奖日跳过。
const PDD_NAME = "拼多多打卡";
const PDD_STATE_KEY = "pdd_egern_state_v1";
const PDD_API_BASE = "https://m.pinduoduo.net/proxy/api/api";
const PDD_DEFAULT_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Model/iPhone15,3 phh_ios_version/8.35.0 phh_ios_build/202612071710 pversion/0";
const PDD_PAGE_URL = "https://m.pinduoduo.net/tandy_vase.html?__rp_name=xbrand_points_landing&_pdd_fs=1&_pdd_tc=ffffff&_pdd_sbs=1&access_from=home&anchor_module=point_sign_module";
// 超时分层（20261231a）：模块 schedule/manual timeout=120s，脚本内部总时限 100s 先收尾
// （留 20s 给通知/落盘），单次请求（含 resp.text() 读体）最多 15s，且不超过总时限剩余量。
const PDD_INTERNAL_DEADLINE_MS = 100000;
const PDD_REQUEST_TIMEOUT_MS = 15000;
const PDD_FINISH_RESERVE_MS = 3000;
const PDD_LOCK_KEY = "pdddk_egern_lock_v1";
const PDD_LOCK_TTL_MS = 110000;
const PDD_DAILY_KEY = "pdddk_egern_daily_v1";
const PDD_ATTEMPT_KEY = "pdddk_egern_attempt_v1";
const PDD_DONE_STATUSES = ["已打卡", "打卡成功", "抽奖日"];
let PDD_DEADLINE_AT = 0;

function pddHeader(headers, name) {
    if (headers && typeof headers.get === "function") { try { return String(headers.get(name) || ""); } catch (e) {} }
    const keys = Object.keys(headers || {});
    const target = String(name).toLowerCase();
    for (let i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === target) return String(headers[keys[i]] || "");
    }
    return "";
}

let CTX = null;
function pddLoad() {
    try { const obj = CTX.storage.getJSON(PDD_STATE_KEY); return obj && typeof obj === "object" ? obj : {}; }
    catch (e) { return {}; }
}
function pddSave(state) { CTX.storage.setJSON(PDD_STATE_KEY, state); }
function pddNotify(title, body) {
    try { CTX.notify({ title: PDD_NAME + " " + title, body: body || "", sound: true, duration: 8 }); } catch (e) {}
}

function pddLog(text) {
    console.log("[拼多多打卡] " + text);
}

function pddError(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function pddSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function pddTimeoutError(label, ms) {
    const err = new Error(label + "超时（" + Math.round(ms / 1000) + " 秒）");
    err.code = "PDD_TIMEOUT";
    return err;
}

// 给任意一步（含读响应体）套硬时限：底层请求即使挂住不回，脚本也能按时收尾，
// 不等模块 120s 强杀（强杀时通知和落盘都来不及）。
function pddWithTimeout(promise, ms, label) {
    let timer = null;
    const limit = new Promise((resolve, reject) => {
        timer = setTimeout(() => reject(pddTimeoutError(label, ms)), ms);
    });
    return Promise.race([promise, limit]).finally(() => { if (timer) clearTimeout(timer); });
}

function pddRemainingMs() {
    if (!PDD_DEADLINE_AT) return PDD_INTERNAL_DEADLINE_MS;
    return PDD_DEADLINE_AT - Date.now();
}

// 单次请求预算：不超过 15s，也不超过内部总时限剩余量（再留收尾余量）。
function pddRequestBudgetMs(label) {
    const budget = Math.min(PDD_REQUEST_TIMEOUT_MS, pddRemainingMs() - PDD_FINISH_RESERVE_MS);
    if (budget <= 1000) throw pddTimeoutError(label || "请求", Math.max(budget, 0));
    return budget;
}

function pddParseCookie(str) {
    const map = {};
    String(str || "").split(";").forEach(part => {
        const idx = part.indexOf("=");
        if (idx <= 0) return;
        const key = part.slice(0, idx).trim();
        const val = part.slice(idx + 1).trim();
        if (key) map[key] = val;
    });
    return map;
}

function pddCookieLine(map) {
    return Object.keys(map || {}).filter(k => map[k] !== undefined && map[k] !== "").map(k => k + "=" + map[k]).join("; ");
}

function pddMergeCookies(dst, src) {
    let changed = false;
    Object.keys(src || {}).forEach(key => {
        const val = String(src[key] === undefined ? "" : src[key]);
        if (!val) return;
        if (String(dst[key] === undefined ? "" : dst[key]) !== val) {
            dst[key] = val;
            changed = true;
        }
    });
    return changed;
}

function pddNum(val, fallback) {
    const n = Number(val);
    return isFinite(n) ? n : fallback;
}

function pddCaptureRequest(req) {
    const url = String((req && req.url) || "");
    const headers = (req && req.headers) || {};
    const st = pddLoad();
    const isApiHost = /^https?:\/\/api\.pinduoduo\.com\//i.test(url);
    const bucketName = isApiHost ? "apiCookies" : "cookies";
    if (!st[bucketName] || typeof st[bucketName] !== "object") st[bucketName] = {};

    let dirty = false;
    const oldToken = st.token || "";

    const cookieMap = pddParseCookie(pddHeader(headers, "cookie"));
    if (Object.keys(cookieMap).length && pddMergeCookies(st[bucketName], cookieMap)) dirty = true;

    const hdrToken = pddHeader(headers, "accesstoken").trim();
    const web = st.cookies || {};

    if (hdrToken) {
        if (hdrToken !== oldToken) {
            st.token = hdrToken;
            st.cookies = st.cookies || {};
            st.cookies.PDDAccessToken = hdrToken;
            dirty = true;
        }
    } else if (!oldToken && web.PDDAccessToken) {
        st.token = web.PDDAccessToken;
        dirty = true;
    }

    const uidMatch = url.match(/[?&]pdduid=(\d+)/);
    const uidCandidate = (uidMatch && uidMatch[1] !== "0" ? uidMatch[1] : "") || (web.pdd_user_id && web.pdd_user_id !== "0" ? web.pdd_user_id : "");
    if (uidCandidate && uidCandidate !== "0" && uidCandidate !== st.uid) {
        st.uid = uidCandidate;
        dirty = true;
    }
    if (web.pdd_user_uin && web.pdd_user_uin !== st.uin) {
        st.uin = web.pdd_user_uin;
        dirty = true;
    }

    const anti = pddHeader(headers, "anti-token").trim();
    if (anti && anti.length >= 20 && anti !== st.antiToken) {
        st.antiToken = anti;
        dirty = true;
    }

    const ua = pddHeader(headers, "user-agent").trim();
    if (ua && !isApiHost && /iPhone|iPad|Android/i.test(ua) && ua !== st.ua) {
        st.ua = ua;
        dirty = true;
    }

    const referer = pddHeader(headers, "referer").trim();
    if (referer && /xbrand_points_landing|tandy_vase/i.test(referer) && referer !== st.pageUrl) {
        st.pageUrl = referer;
        dirty = true;
    }

    const tokenChanged = !!(st.token && st.token !== oldToken);
    if (dirty) {
        st.updatedAt = Date.now();
        pddSave(st);
        if (tokenChanged) {
            pddLog("CK 已" + (oldToken ? "更新" : "获取") + "，Cookie 项数=" + Object.keys(st.cookies || {}).length + "，anti-token=" + (st.antiToken ? "有" : "无"));
            if (!oldToken) pddNotify("CK 获取成功", "登录凭证已自动保存，每日自动打卡");
            // 重复更新静默，不弹通知防刷屏
        }
    }
}

function pddBuildCookie(st) {
    const map = Object.assign({}, st.cookies || {});
    if (st.token) map.PDDAccessToken = st.token;
    if (st.uid) map.pdd_user_id = st.uid;
    if (st.uin) map.pdd_user_uin = st.uin;
    return pddCookieLine(map);
}

async function pddPost(st, path, payload) {
    const url = PDD_API_BASE + path + (path.indexOf("?") >= 0 ? "&" : "?") + "pdduid=" + encodeURIComponent(st.uid || "0");
    const headers = {
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9",
        "Content-Type": "application/json;charset=UTF-8",
        "Origin": "https://m.pinduoduo.net",
        "Referer": st.pageUrl || PDD_PAGE_URL,
        "User-Agent": st.ua || PDD_DEFAULT_UA,
        "Cookie": pddBuildCookie(st),
        "p-mode": "1"
    };
    if (st.antiToken) headers["anti-token"] = st.antiToken;
    const budget = pddRequestBudgetMs("请求");
    // 发请求 + 读体 text() 一起限时：只给 http.post 传 timeout 管不住 text() 挂起。
    return pddWithTimeout((async () => {
        const resp = await CTX.http.post(url, { headers: headers, body: JSON.stringify(payload || {}), timeout: budget, redirect: "follow" });
        const body = await resp.text();
        let json = null;
        try { json = JSON.parse(body || ""); } catch (e) { json = null; }
        return { status: resp.status, json: json, body: body || "" };
    })(), budget, "请求");
}

function pddRespCode(json) {
    if (!json || typeof json !== "object") return null;
    if (json.error_code !== undefined && json.error_code !== null) return pddNum(json.error_code, null);
    if (json.errorCode !== undefined && json.errorCode !== null) return pddNum(json.errorCode, null);
    return null;
}

function pddRespMsg(json) {
    if (!json || typeof json !== "object") return "";
    return String(json.error_msg || json.errorMsg || json.message || json.toast || "");
}

function pddIsAuthFail(json) {
    const code = pddRespCode(json);
    return code === 40001 || code === 40003 || code === 43058;
}

function pddIsRisk(json) {
    const code = pddRespCode(json);
    const msg = pddRespMsg(json);
    return code === 54001 || code === 54002 || code === 54003 || code === 43042 || code === 10018 || /风控|验证|拦截|频繁|异常|anti/i.test(msg);
}

function pddAnalyzeIndex(json) {
    const root = (json && (json.result || json.data)) || {};
    const signIn = root.signIn || root.sign_in || {};
    const rawList = signIn.sevenSignItemList || signIn.seven_sign_item_list || [];
    const list = Array.isArray(rawList) ? rawList : [];
    const btn = signIn.signBtnStatus !== undefined ? pddNum(signIn.signBtnStatus, -1) : pddNum(signIn.sign_btn_status, -1);
    let today = null;
    for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (it && (it.todayItem === true || it.today_item === true)) { today = it; break; }
    }
    if (!today) {
        for (let i = 0; i < list.length; i++) {
            const it = list[i];
            if (it && (pddNum(it.status, -1) === 0 || pddNum(it.status, -1) === 3)) { today = it; break; }
        }
    }
    const status = today ? pddNum(today.status, -1) : -1;
    const isDraw = !!(today && (today.isDraw === true || today.is_draw === true));
    let state = "unknown";
    if (isDraw) state = "draw";
    else if (today && status === 0) state = "can";
    else if (today && (status === 1 || status === 3)) state = "signed";
    else if (!today && btn === 0) state = "can";
    else if (!today && btn > 0) state = "signed";
    else if (status === 4) state = "notSign";
    const daysRaw = signIn.signInStatus !== undefined ? signIn.signInStatus : signIn.sign_in_status;
    const days = daysRaw !== undefined && daysRaw !== null && daysRaw !== "" && isFinite(Number(daysRaw)) ? Number(daysRaw) : null;
    const pointRaw = root.point !== undefined ? root.point : root.userPoint;
    const point = pointRaw !== undefined && pointRaw !== null && pointRaw !== "" && isFinite(Number(pointRaw)) ? Number(pointRaw) : null;
    return {
        state: state,
        status: status,
        btn: btn,
        isDraw: isDraw,
        days: days,
        point: point,
        hasSignModule: !!(root.signIn || root.sign_in)
    };
}

function pddSummary(info) {
    const parts = [];
    if (info && info.point !== null && info.point !== undefined) parts.push("积分：" + info.point);
    if (info && info.days !== null && info.days !== undefined) parts.push("连续打卡：" + info.days + " 天");
    return parts.join("\n");
}


// 签到时间参数（模块环境变量签到小时/分钟，默认 8:18）+ 小组件数据
function pddSignTime() {
  let h=8,m=18;
  try { const eh=parseInt(CTX&&CTX.env&&CTX.env['签到小时'],10), em=parseInt(CTX&&CTX.env&&CTX.env['签到分钟'],10);
    if (eh>=0&&eh<=23) h=eh; if (em>=0&&em<=59) m=em; } catch(_){}
  return {h,m};
}
function pddSaveDaily(gain, status, extra) {
  try {
    const t=new Date(); const z=n=>String(n).padStart(2,'0');
    const today=`${t.getFullYear()}-${z(t.getMonth()+1)}-${z(t.getDate())}`;
    const st=pddSignTime();
    CTX.storage.setJSON(PDD_DAILY_KEY,{date:today,gain:gain||'',status:status||'',extra:extra||'',
      signTime:z(st.h)+':'+z(st.m),updatedAt:`${today} ${z(t.getHours())}:${z(t.getMinutes())}`});
  } catch(_){}
}

// CK 自动刷新（老板定顺序：先用已存 CK 查状态/打卡，成功不刷新；鉴权失效才刷新重试一次）
// 刷新接口字段照 MaYIHEI/paperclip 原拼多多脚本：POST api/galilei/refresh/token?pdduid=，
// 头 accesstoken，体 {access_token}，成功返回 access_token(长度>20)，回存 uid/uin
async function pddRefreshToken(st) {
    const now = Date.now();
    if (st.lastRefreshAttempt && now - st.lastRefreshAttempt < 30*60*1000) return false;
    let budget;
    try { budget = pddRequestBudgetMs("CK 刷新请求"); }
    catch (e) { pddLog("CK 自动刷新跳过：" + pddError(e)); return false; }
    st.lastRefreshAttempt = now; pddSave(st);
    const oldToken = st.token;
    try {
        const headers = {
            "Accept": "application/json, text/plain, */*",
            "Content-Type": "application/json;charset=UTF-8",
            "User-Agent": st.ua || PDD_DEFAULT_UA,
            "accesstoken": oldToken,
            "Cookie": pddCookieLine(Object.assign({}, st.apiCookies || {}, st.cookies || {}, { PDDAccessToken: oldToken }))
        };
        if (st.antiToken) headers["anti-token"] = st.antiToken;
        const got = await pddWithTimeout((async () => {
            const r = await CTX.http.post(
                "https://api.pinduoduo.com/api/galilei/refresh/token?pdduid=" + encodeURIComponent(st.uid || "0"),
                { headers: headers, body: JSON.stringify({ access_token: oldToken }), timeout: budget, redirect: "follow" });
            return { resp: r, body: await r.text() };
        })(), budget, "CK 刷新请求");
        const resp = got.resp;
        const body = got.body;
        let json = null; try { json = JSON.parse(body || ""); } catch (e) {}
        const setCookie = pddHeader(resp.headers, "set-cookie");
        if (setCookie) {
            const sm = pddParseCookie(setCookie.replace(/,(?=[^;,=]+?=)/g, ";"));
            st.apiCookies = st.apiCookies || {}; pddMergeCookies(st.apiCookies, sm);
        }
        const nt = json && (json.access_token || (json.result && json.result.access_token));
        if (!nt || String(nt).length <= 20) { pddLog("CK 自动刷新失败"); return false; }
        const cur = pddLoad();
        if (cur.token && cur.token !== oldToken) { Object.assign(st, cur); pddLog("期间已抓到新 CK，不覆盖"); return true; }
        st.token = String(nt);
        st.cookies = st.cookies || {}; st.cookies.PDDAccessToken = st.token;
        const r = (json.result && typeof json.result === "object") ? json.result : json;
        if (r.uid) st.uid = String(r.uid);
        if (r.uin) st.uin = String(r.uin);
        st.lastRefreshAt = now; st.updatedAt = now; pddSave(st);
        pddLog("CK 自动刷新成功");
        return true;
    } catch (e) { pddLog("CK 自动刷新异常：" + pddError(e)); return false; }
}

async function pddCron() {
    const st = pddLoad();
    if (!st.token && !st.uid) {
        pddNotify("未获取到 CK", "请先打开拼多多 → 百亿补贴会员页（打卡页）一次，自动获取登录凭证");
        return;
    }
    if (!st.token || !st.uid) {
        pddNotify("CK 不完整", "缺少 " + (!st.token ? "PDDAccessToken" : "pdd_user_id") + "，请打开拼多多百亿补贴会员页一次");
        return;
    }
    pddLog("开始：uid=" + st.uid + "，token 长度=" + st.token.length);

    let indexRes;
    try {
        indexRes = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true });
    } catch (e) {
        pddNotify("打卡失败", "网络请求失败：" + pddError(e));
        return;
    }
    pddLog("index HTTP=" + indexRes.status + " body=" + String(indexRes.body || "").slice(0, 200));

    if (pddIsAuthFail(indexRes.json)) {
        if (await pddRefreshToken(st)) {
            try { indexRes = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true }); }
            catch (e) { pddLog("刷新后复查异常：" + pddError(e)); }
        }
        if (pddIsAuthFail(indexRes.json)) {
            pddNotify("拼多多 CK 已失效", "自动刷新也失败，请打开拼多多 App 或百亿补贴会员打卡页一次，自动捕获新的 CK");
            return;
        }
    }
    if (!indexRes.json || indexRes.json.success === false) {
        const msg = pddRespMsg(indexRes.json) || ("HTTP " + indexRes.status);
        const code = pddRespCode(indexRes.json);
        pddNotify(pddIsRisk(indexRes.json) ? "打卡被风控" : "打卡失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
        return;
    }

    const before = pddAnalyzeIndex(indexRes.json);
    pddLog("状态=" + before.state + "，btn=" + before.btn + "，今日status=" + before.status + "，积分=" + before.point + "，连续=" + before.days);

    if (before.state === "signed") {
        pddNotify("今日已打卡", pddSummary(before) || "明日可继续打卡"); pddSaveDaily("今日已打卡", "已打卡", pddSummary(before).replace(/\n/g," · "));
        st.lastRunDate = pddToday();
        st.lastResult = "signed";
        pddSave(st);
        return;
    }
    if (before.state === "draw") {
        pddSaveDaily("抽奖日已跳过", "抽奖日", pddSummary(before).replace(/\n/g," · ")); pddNotify("今日为打卡抽奖日", "已跳过，不自动抽奖" + (pddSummary(before) ? "\n" + pddSummary(before) : ""));
        st.lastRunDate = pddToday();
        st.lastResult = "draw";
        pddSave(st);
        return;
    }
    if (before.state !== "can") {
        pddNotify("今日暂不可打卡", (before.hasSignModule ? "未找到可打卡状态" : "页面未返回打卡模块") + (pddSummary(before) ? "\n" + pddSummary(before) : ""));
        st.lastRunDate = pddToday();
        st.lastResult = "unknown";
        pddSave(st);
        return;
    }

    let signRes;
    try {
        signRes = await pddPost(st, "/brand-burberry/bybt_point/manual_sign", { is_draw: false, isPostRisk: true });
    } catch (e) {
        pddNotify("打卡失败", "签到请求失败：" + pddError(e));
        return;
    }
    pddLog("manual_sign HTTP=" + signRes.status + " body=" + String(signRes.body || "").slice(0, 200));

    if (pddIsAuthFail(signRes.json)) {
        let recovered = false;
        if (await pddRefreshToken(st)) {
            try {
                const re = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true });
                if (re.json && !pddIsAuthFail(re.json)) {
                    const info = pddAnalyzeIndex(re.json);
                    if (info.state === "signed") {
                        pddNotify("今日已打卡", pddSummary(info) || "明日可继续打卡");
                        pddSaveDaily("今日已打卡", "已打卡", pddSummary(info).replace(/\n/g, " · "));
                        st.lastRunDate = pddToday();
                        st.lastResult = "signed";
                        pddSave(st);
                        return;
                    }
                    if (info.state === "can") {
                        signRes = await pddPost(st, "/brand-burberry/bybt_point/manual_sign", { is_draw: false, isPostRisk: true });
                        recovered = !pddIsAuthFail(signRes.json);
                    }
                }
            } catch (e) { pddLog("刷新后重试异常：" + pddError(e)); }
        }
        if (!recovered) {
            pddNotify("拼多多 CK 已失效", "自动刷新也失败，请打开拼多多 App 或百亿补贴会员打卡页一次，自动捕获新的 CK");
            return;
        }
    }
    if (!signRes.json || signRes.json.success === false) {
        const msg = pddRespMsg(signRes.json) || ("HTTP " + signRes.status);
        const code = pddRespCode(signRes.json);
        if (/已打卡|已签到|已签|重复/.test(msg)) {
            pddNotify("今日已打卡", (pddSummary(before) ? pddSummary(before) + "\n" : "") + msg);
            pddSaveDaily("今日已打卡", "已打卡", pddSummary(before).replace(/\n/g, " · "));
            st.lastRunDate = pddToday();
            st.lastResult = "signed";
            pddSave(st);
            return;
        }
        pddNotify(pddIsRisk(signRes.json) ? "打卡被风控" : "打卡失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
        return;
    }

    const signResult = (signRes.json && (signRes.json.result || {})) || {};
    const toast = String(signResult.toast || signRes.json.toast || "").trim();

    await pddSleep(Math.max(0, Math.min(1000, pddRemainingMs() - PDD_FINISH_RESERVE_MS - 1000)));
    let after = before;
    try {
        const again = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true });
        if (again.json && again.json.success !== false && !pddIsAuthFail(again.json)) after = pddAnalyzeIndex(again.json);
    } catch (e) {
        pddLog("复查失败：" + pddError(e));
    }

    const lines = [];
    if (toast) lines.push(toast);
    if (after.point !== null && before.point !== null && after.point !== before.point) {
        lines.push("积分：" + before.point + " → " + after.point + "（+" + (after.point - before.point) + "）");
    } else if (after.point !== null) {
        lines.push("积分：" + after.point);
    }
    if (after.days !== null && after.days !== undefined) lines.push("连续打卡：" + after.days + " 天");
    pddNotify("拼多多打卡成功", lines.join("\n") || "打卡完成"); pddSaveDaily(lines[0]||"打卡完成", "打卡成功", lines.slice(1).join(" · "));

    st.lastRunDate = pddToday();
    st.lastResult = "signed";
    pddSave(st);
}

function pddToday() {
    const d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

// 今日是否已收尾成功（已打卡/打卡成功/抽奖日跳过）。只认成功终态：
// 失败不写 daily、lastResult 也不是 signed/draw，补签照常在 30 分钟节流后重试。
function pddTodayDone() {
    const today = pddToday();
    try {
        const d = CTX.storage.getJSON(PDD_DAILY_KEY);
        if (d && d.date === today && PDD_DONE_STATUSES.indexOf(d.status) >= 0) return d.status;
    } catch (_) {}
    try {
        const st = pddLoad();
        if (st.lastRunDate === today && (st.lastResult === "signed" || st.lastResult === "draw")) {
            return st.lastResult === "draw" ? "抽奖日" : "已打卡";
        }
    } catch (_) {}
    return "";
}

// 补签判定（纯检查，不落盘）：到点后今日未成功、且距上次尝试满 30 分钟才跑。
// 尝试时间改到真正拿到锁开跑时才记，免得被锁/已成功挡下的触发白烧 30 分钟节流。
function pddCronDue() {
  const st=pddSignTime(); const n=new Date();
  if (n.getHours()*60+n.getMinutes() < st.h*60+st.m) return false;
  if (pddTodayDone()) return false;
  try { const a=CTX.storage.getJSON(PDD_ATTEMPT_KEY); if (a && a.ts && n.getTime()-a.ts < 30*60*1000) return false; } catch(_){}
  return true;
}

// 锁防叠跑：定时每分钟触发 + 手动入口可能撞车。锁带 TTL，进程被强杀后
// 最多等 TTL 自动失效，不会永久卡死（storage 无 CAS，极小概率同刻双抢，靠今日节流兜底）。
function pddAcquireLock() {
    const now = Date.now();
    try {
        const cur = CTX.storage.getJSON(PDD_LOCK_KEY);
        if (cur && cur.ts && now - cur.ts < PDD_LOCK_TTL_MS) return "";
    } catch (_) {}
    const id = now + "-" + Math.random().toString(36).slice(2, 10);
    try { CTX.storage.setJSON(PDD_LOCK_KEY, { id: id, ts: now, date: pddToday() }); } catch (_) { return ""; }
    return id;
}

function pddReleaseLock(id) {
    if (!id) return;
    try {
        const cur = CTX.storage.getJSON(PDD_LOCK_KEY);
        if (cur && cur.id === id) CTX.storage.setJSON(PDD_LOCK_KEY, { id: "", ts: 0, date: pddToday() });
    } catch (_) {}
}

export default async function (ctx) {
    CTX = ctx;
    if (ctx.request) {
        try { pddCaptureRequest(ctx.request); } catch (e) { pddLog("hook 异常：" + pddError(e)); }
        return undefined;
    }
    const isCron = !!ctx.cron;
    if (isCron && !pddCronDue()) return undefined;
    // 今日成功节流对定时和手动一视同仁：已收尾就不再发请求（手动只回一句状态）。
    const done = pddTodayDone();
    if (done) {
        pddLog("今日已收尾（" + done + "），跳过");
        if (!isCron) pddNotify("今日已打卡", "今天已完成（" + done + "），不再重复请求");
        return undefined;
    }
    const lockId = pddAcquireLock();
    if (!lockId) {
        pddLog("已有打卡在跑，跳过本次触发");
        if (!isCron) pddNotify("正在打卡", "上一次打卡还在运行，等它收尾再试");
        return undefined;
    }
    PDD_DEADLINE_AT = Date.now() + PDD_INTERNAL_DEADLINE_MS;
    let keepLock = false;
    try {
        // 拿到锁真正开跑才记尝试时间（仅定时：手动失败不挡到点补签）。
        if (isCron) {
            try { CTX.storage.setJSON(PDD_ATTEMPT_KEY, { ts: Date.now(), date: pddToday() }); } catch (_) {}
        }
        await pddWithTimeout(pddCron(), PDD_INTERNAL_DEADLINE_MS, "打卡整体");
    } catch (e) {
        pddLog("cron 异常：" + pddError(e));
        if (e && e.code === "PDD_TIMEOUT") {
            // 整体兜底触发说明底层还有一步没回来：保留锁到 TTL 防叠跑，
            // 30 分钟尝试节流后补签重试。
            keepLock = true;
            pddNotify("打卡超时", "已在内部时限内收尾，稍后自动补签重试");
        } else {
            pddNotify("打卡异常", pddError(e));
        }
    } finally {
        PDD_DEADLINE_AT = 0;
        if (!keepLock) pddReleaseLock(lockId);
    }
    return undefined;
}
