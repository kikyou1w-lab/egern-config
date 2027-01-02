// 拼多多打卡（Egern 版）
// 移植自 ZenmoFeiShi/Qx pdddk.js v1.2.0（2026-12-21 版，圈X脚本）：每日打卡+消费券自动点亮，
// 仅把圈X API 换成 Egern 的 ctx：$request -> ctx.request，$task.fetch -> ctx.http.post，
// $prefs -> ctx.storage，$notify -> ctx.notify。CK 通知只首次弹、重复更新静默。
// 用法：装模块、开解密信任证书，打开拼多多进百亿补贴会员打卡页抓 CK；每天 8:18 自动打卡+消费券点亮，抽奖日跳过。
// 保留自有修复：CK 先签后刷新、超时限时、节流锁、小组件、签到时间参数。
// 2027-01-02 修复组B：已有完整CK不覆盖（失效标记后才重抓）、回存前重读合并防冲新CK、打卡+点亮通知合并一条。
const PDD_NAME = "拼多多打卡";
const PDD_STATE_KEY = "pdd_egern_state_v1";
const PDD_API_BASE = "https://m.pinduoduo.net/proxy/api/api";
const PDD_DEFAULT_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Model/iPhone15,3 phh_ios_version/8.35.0 phh_ios_build/202612071710 pversion/0";
const PDD_PAGE_URL = "https://m.pinduoduo.net/tandy_vase.html?__rp_name=xbrand_points_landing&_pdd_fs=1&_pdd_tc=ffffff&_pdd_sbs=1&access_from=home&anchor_module=point_sign_module";
// 超时分层（20261231b）：v1.2.0 点亮浏览任务最长等 55s，模块 schedule/manual timeout 放到 300s，
// 脚本内部总时限 260s 先收尾，单次请求（含 resp.text() 读体）最多 15s，且不超过总时限剩余量。
const PDD_INTERNAL_DEADLINE_MS = 260000;
const PDD_REQUEST_TIMEOUT_MS = 15000;
const PDD_FINISH_RESERVE_MS = 3000;
const PDD_LOCK_KEY = "pdddk_egern_lock_v1";
const PDD_LOCK_TTL_MS = 270000;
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
    try {
        const obj = CTX.storage.getJSON(PDD_STATE_KEY);
        const st = obj && typeof obj === "object" ? obj : {};
        // 记住读入时的 token/更新时间作回存合并基线（不可枚举，不进存储）
        try {
            Object.defineProperty(st, "_baseToken", { value: st.token || "", writable: true, enumerable: false });
            Object.defineProperty(st, "_baseUpdatedAt", { value: st.updatedAt || 0, writable: true, enumerable: false });
        } catch (e) {}
        return st;
    } catch (e) { return {}; }
}
function pddSave(state) { CTX.storage.setJSON(PDD_STATE_KEY, state); }
// CK 完整判定与失效标记（2027-01-02 修复组B）：已有完整 CK（token+uid）时
// 抓包不覆盖凭证字段，只更新页面/点亮参数；鉴权失效且自动刷新也失败后
// 打 ckInvalid 标记，才允许重抓覆盖，重抓成功或任务跑通即清标记。
function pddCkComplete(st) { return !!(st && st.token && st.uid); }
function pddMarkCkInvalid() {
    try {
        const cur = pddLoad();
        if (!cur.ckInvalid) {
            cur.ckInvalid = true;
            cur.ckInvalidAt = Date.now();
            cur.updatedAt = Date.now();
            pddSave(cur);
        }
    } catch (e) {}
}
function pddClearCkInvalidOn(st) { if (st) { st.ckInvalid = false; delete st.ckInvalidAt; } }
// 回存前重读合并（2027-01-02 修复组B）：任务跑几分钟期间抓包可能已存入新 CK，
// 直接 pddSave(旧 st) 会把新 CK 冲回旧值。回存时重读最新存储：期间 token 变了
// （且不是本任务刷新出来的）以最新凭证/页面参数为准，只合并本任务的运行结果字段；
// 期间只打了失效标记也保留标记，不被旧 st 清掉。
const PDD_CK_FIELDS = ["token", "cookies", "apiCookies", "uid", "uin", "etag", "antiToken", "ua", "ckInvalid", "ckInvalidAt"];
const PDD_PAGE_FIELDS = ["pageUrl", "bsPageUrl", "lightEncrypt", "lightAccessFrom", "accessFrom", "lightPageSeenAt"];
function pddSaveMerged(st) {
    try {
        const cur = pddLoad();
        const baseToken = st._baseToken;
        const baseUpdated = st._baseUpdatedAt || 0;
        const merged = Object.assign({}, st);
        const externalNewCk = !!(cur.token && baseToken !== undefined && cur.token !== baseToken && cur.token !== st.token);
        const externalMark = !!(cur.updatedAt && baseUpdated && cur.updatedAt > baseUpdated
            && cur.token && cur.token === st.token && !!cur.ckInvalid !== !!st.ckInvalid);
        if (externalNewCk || externalMark) {
            PDD_CK_FIELDS.forEach(k => { if (cur[k] !== undefined) merged[k] = cur[k]; else delete merged[k]; });
            PDD_PAGE_FIELDS.forEach(k => { if (cur[k] !== undefined) merged[k] = cur[k]; });
            merged.updatedAt = Math.max(cur.updatedAt || 0, st.updatedAt || 0);
            pddLog("回存前发现期间已更新 CK，合并保留最新 CK 不覆盖");
        }
        pddSave(merged);
        Object.keys(merged).forEach(k => { st[k] = merged[k]; });
        try { st._baseToken = merged.token || ""; st._baseUpdatedAt = merged.updatedAt || 0; } catch (e) {}
        return merged;
    } catch (e) { pddSave(st); return st; }
}
// 通知合并（2027-01-02 修复组B）：打卡与消费券点亮在同一轮里各弹一条是双弹，
// 任务期间通知先排队，收尾合并成一条发；抓 CK 等任务外通知照常即时弹。
let PDD_NOTIFY_QUEUE = null;
function pddNotifyNow(title, body) {
    try { CTX.notify({ title: PDD_NAME + " " + title, body: body || "", sound: true, duration: 8 }); } catch (e) {}
}
function pddNotify(title, body) {
    if (PDD_NOTIFY_QUEUE) { PDD_NOTIFY_QUEUE.push({ title: title, body: body || "" }); return; }
    pddNotifyNow(title, body);
}
function pddFlushNotify() {
    const q = PDD_NOTIFY_QUEUE;
    PDD_NOTIFY_QUEUE = null;
    if (!q || !q.length) return;
    if (q.length === 1) { pddNotifyNow(q[0].title, q[0].body); return; }
    const title = q.map(x => x.title).join(" · ");
    const body = q.map(x => "【" + x.title + "】" + (x.body ? "\n" + x.body : "")).join("\n——————\n");
    pddNotifyNow(title.length > 40 ? "打卡结果" : title, body);
}
// 失败通知每日节流(审计): 定时同类失败每天最多弹1次,手动照常弹
function pddNotifyFail(title, body) {
    if (PDD_IS_CRON) {
        const d = new Date(); const z = n => String(n).padStart(2, "0");
        const key = "pdddk_notify_fail_" + title + "_" + d.getFullYear() + "-" + z(d.getMonth()+1) + "-" + z(d.getDate());
        try { if (CTX.storage.get(key)) { pddLog("失败通知每日节流跳过：" + title); return; } CTX.storage.set(key, "1"); } catch (e) {}
    }
    pddNotify(title, body);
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

function pddVal(obj, keys) {
    if (!obj || typeof obj !== "object") return undefined;
    for (let i = 0; i < keys.length; i++) {
        const v = obj[keys[i]];
        if (v !== undefined && v !== null) return v;
    }
    return undefined;
}

function pddParseQuery(url) {
    const out = {};
    const str0 = String(url || "");
    const q = str0.indexOf("?");
    if (q < 0) return out;
    let str = str0.slice(q + 1);
    const h = str.indexOf("#");
    if (h >= 0) str = str.slice(0, h);
    str.split("&").forEach(pair => {
        const idx = pair.indexOf("=");
        if (idx <= 0) return;
        const key = pair.slice(0, idx);
        let val = pair.slice(idx + 1);
        try { val = decodeURIComponent(val.replace(/\+/g, "%20")); } catch (e) {}
        out[key] = val;
    });
    return out;
}

function pddCaptureRequest(req) {
    const url = String((req && req.url) || "");
    const headers = (req && req.headers) || {};
    const st = pddLoad();
    const oldInvalid = !!st.ckInvalid;
    if (pddCkComplete(st) && !st.ckInvalid) {
        // 已有完整 CK 且未打失效标记：凭证字段（token/cookie/uid/etag/anti-token）
        // 一律不覆盖，只更新页面与消费券点亮参数，防随手请求把好 CK 冲坏。
        let dirty0 = false;
        const referer0 = pddHeader(headers, "referer").trim();
        if (referer0 && /xbrand_points_landing|tandy_vase/i.test(referer0) && referer0 !== st.pageUrl) { st.pageUrl = referer0; dirty0 = true; }
        const urlQuery0 = pddParseQuery(url);
        const refQuery0 = pddParseQuery(referer0);
        if (urlQuery0.access_from && urlQuery0.access_from !== st.accessFrom) { st.accessFrom = urlQuery0.access_from; dirty0 = true; }
        if (!/^https?:\/\/api\.pinduoduo\.com\//i.test(url) && /m\.pinduoduo\.net/i.test(url) && /brand_activity_subsidy\.html/i.test(url) && /[?&]home_rec_goods=/i.test(url) && url !== st.bsPageUrl) { st.bsPageUrl = url; dirty0 = true; }
        const lightByUrl0 = /(?:[?&]__rp_name=xbrand_special_sale(?:&|$)|xbrand_special_sale\.html)/i.test(url);
        const lightByRef0 = /(?:[?&]__rp_name=xbrand_special_sale(?:&|$)|xbrand_special_sale\.html)/i.test(referer0);
        if (lightByUrl0 || lightByRef0) {
            const encrypt0 = (lightByUrl0 && urlQuery0.encrypt_access_from) || (lightByRef0 && refQuery0.encrypt_access_from) || "";
            if (encrypt0 && encrypt0 !== st.lightEncrypt) { st.lightEncrypt = encrypt0; dirty0 = true; }
            const accessFrom0 = (lightByUrl0 && urlQuery0.access_from) || (lightByRef0 && refQuery0.access_from) || "";
            if (accessFrom0 && accessFrom0 !== st.lightAccessFrom) { st.lightAccessFrom = accessFrom0; dirty0 = true; }
            const now0 = Date.now();
            if (!st.lightPageSeenAt || now0 - st.lightPageSeenAt > 86400000) { st.lightPageSeenAt = now0; dirty0 = true; }
        }
        if (dirty0) { st.updatedAt = Date.now(); pddSaveMerged(st); }
        return;
    }
    const isApiHost = /^https?:\/\/api\.pinduoduo\.com\//i.test(url);
    const bucketName = isApiHost ? "apiCookies" : "cookies";
    if (!st[bucketName] || typeof st[bucketName] !== "object") st[bucketName] = {};

    let dirty = false;
    const oldToken = st.token || "";

    const cookieMap = pddParseCookie(pddHeader(headers, "cookie"));
    if (Object.keys(cookieMap).length && pddMergeCookies(st[bucketName], cookieMap)) dirty = true;

    const etag = pddHeader(headers, "etag").trim() || cookieMap.ETag || cookieMap.etag || "";
    if (etag && etag !== st.etag) { st.etag = etag; dirty = true; }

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

    const urlQuery = pddParseQuery(url);
    const refQuery = pddParseQuery(referer);
    if (urlQuery.access_from && urlQuery.access_from !== st.accessFrom) {
        st.accessFrom = urlQuery.access_from; dirty = true;
    }
    if (!isApiHost && /m\.pinduoduo\.net/i.test(url) && /brand_activity_subsidy\.html/i.test(url) && /[?&]home_rec_goods=/i.test(url) && url !== st.bsPageUrl) {
        st.bsPageUrl = url; dirty = true;
    }
    const lightByUrl = /(?:[?&]__rp_name=xbrand_special_sale(?:&|$)|xbrand_special_sale\.html)/i.test(url);
    const lightByRef = /(?:[?&]__rp_name=xbrand_special_sale(?:&|$)|xbrand_special_sale\.html)/i.test(referer);
    if (lightByUrl || lightByRef) {
        const encrypt = (lightByUrl && urlQuery.encrypt_access_from) || (lightByRef && refQuery.encrypt_access_from) || "";
        if (encrypt && encrypt !== st.lightEncrypt) { st.lightEncrypt = encrypt; dirty = true; }
        const accessFrom = (lightByUrl && urlQuery.access_from) || (lightByRef && refQuery.access_from) || "";
        if (accessFrom && accessFrom !== st.lightAccessFrom) { st.lightAccessFrom = accessFrom; dirty = true; }
        const now = Date.now();
        if (!st.lightPageSeenAt || now - st.lightPageSeenAt > 86400000) { st.lightPageSeenAt = now; dirty = true; }
    }

    const tokenChanged = !!(st.token && st.token !== oldToken);
    if (pddCkComplete(st)) pddClearCkInvalidOn(st); // 抓到完整 CK 清失效标记
    if (dirty) {
        st.updatedAt = Date.now();
        pddSave(st); // 抓包是最新凭证来源，直接存（任务回存才走合并防冲）
        if (tokenChanged) {
            pddLog("CK 已" + (oldToken ? "更新" : "获取") + "，Cookie 项数=" + Object.keys(st.cookies || {}).length + "，anti-token=" + (st.antiToken ? "有" : "无"));
            if (!oldToken || oldInvalid) pddNotify(oldInvalid ? "CK 已更新" : "CK 获取成功", "登录凭证已自动保存，每日自动打卡");
            // 其余重复更新静默，不弹通知防刷屏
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

function pddEtagOf(st) {
    return st.etag || (st.cookies && (st.cookies.ETag || st.cookies.etag)) || "";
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
    const etag = pddEtagOf(st);
    if (etag) headers["ETag"] = etag;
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
    // 今日获得只写真增量: 已记到真增量(+N)时,后续"增量未知"不覆盖
    let g=gain||'';
    try{ const old=CTX.storage.getJSON(PDD_DAILY_KEY);
      if(old&&old.date===today&&/^\+\d/.test(String(old.gain||''))&&!/^\+\d/.test(g)) g=old.gain; }catch(_){}
    CTX.storage.setJSON(PDD_DAILY_KEY,{date:today,gain:g,status:status||'',extra:extra||'',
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
    st.lastRefreshAttempt = now; pddSaveMerged(st);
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
        st.lastRefreshAt = now; st.updatedAt = now; pddClearCkInvalidOn(st); pddSaveMerged(st);
        pddLog("CK 自动刷新成功");
        return true;
    } catch (e) { pddLog("CK 自动刷新异常：" + pddError(e)); return false; }
}

let pddAuthFailed = false;
async function pddSignCron() {
    const st = pddLoad();
    if (!st.token && !st.uid) {
        pddNotifyFail("未获取到 CK", "请先打开拼多多 → 百亿补贴会员页（打卡页）一次，自动获取登录凭证");
        return;
    }
    if (!st.token || !st.uid) {
        pddNotifyFail("CK 不完整", "缺少 " + (!st.token ? "PDDAccessToken" : "pdd_user_id") + "，请打开拼多多百亿补贴会员页一次");
        return;
    }
    pddLog("开始：uid=" + st.uid + "，token 长度=" + st.token.length);

    let indexRes;
    try {
        indexRes = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true });
    } catch (e) {
        pddNotifyFail("打卡失败", "网络请求失败：" + pddError(e));
        return;
    }
    pddLog("index HTTP=" + indexRes.status + " body=" + String(indexRes.body || "").slice(0, 200));

    if (pddIsAuthFail(indexRes.json)) {
        if (await pddRefreshToken(st)) {
            try { indexRes = await pddPost(st, "/brand-burberry/bybt_point/index", { access_from: "home", isPostRisk: true }); }
            catch (e) { pddLog("刷新后复查异常：" + pddError(e)); }
        }
        if (pddIsAuthFail(indexRes.json)) {
            pddAuthFailed = true;
            pddMarkCkInvalid(); // 失效标记后才允许重抓覆盖
            pddNotifyFail("拼多多 CK 已失效", "自动刷新也失败，请打开拼多多 App 或百亿补贴会员打卡页一次，自动捕获新的 CK");
            return;
        }
    }
    if (!indexRes.json || indexRes.json.success === false) {
        const msg = pddRespMsg(indexRes.json) || ("HTTP " + indexRes.status);
        const code = pddRespCode(indexRes.json);
        pddNotifyFail(pddIsRisk(indexRes.json) ? "打卡被风控" : "打卡失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
        return;
    }

    const before = pddAnalyzeIndex(indexRes.json);
    pddLog("状态=" + before.state + "，btn=" + before.btn + "，今日status=" + before.status + "，积分=" + before.point + "，连续=" + before.days);

    if (before.state === "signed") {
        pddNotify("今日已打卡", pddSummary(before) || "明日可继续打卡"); pddSaveDaily("已打卡（增量未知）", "已打卡", pddSummary(before).replace(/\n/g," · "));
        st.lastRunDate = pddToday();
        st.lastResult = "signed";
        pddClearCkInvalidOn(st); // 接口能通说明 CK 有效
        pddSaveMerged(st);
        return;
    }
    if (before.state === "draw") {
        pddSaveDaily("抽奖日已跳过", "抽奖日", pddSummary(before).replace(/\n/g," · ")); pddNotify("今日为打卡抽奖日", "已跳过，不自动抽奖" + (pddSummary(before) ? "\n" + pddSummary(before) : ""));
        st.lastRunDate = pddToday();
        st.lastResult = "draw";
        pddClearCkInvalidOn(st);
        pddSaveMerged(st);
        return;
    }
    if (before.state !== "can") {
        pddNotifyFail("今日暂不可打卡", (before.hasSignModule ? "未找到可打卡状态" : "页面未返回打卡模块") + (pddSummary(before) ? "\n" + pddSummary(before) : ""));
        st.lastRunDate = pddToday();
        st.lastResult = "unknown";
        pddSaveMerged(st);
        return;
    }

    let signRes;
    try {
        signRes = await pddPost(st, "/brand-burberry/bybt_point/manual_sign", { is_draw: false, isPostRisk: true });
    } catch (e) {
        pddNotifyFail("打卡失败", "签到请求失败：" + pddError(e));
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
                        pddSaveDaily("已打卡（增量未知）", "已打卡", pddSummary(info).replace(/\n/g, " · "));
                        st.lastRunDate = pddToday();
                        st.lastResult = "signed";
                        pddSaveMerged(st);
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
            pddAuthFailed = true;
            pddMarkCkInvalid(); // 失效标记后才允许重抓覆盖
            pddNotifyFail("拼多多 CK 已失效", "自动刷新也失败，请打开拼多多 App 或百亿补贴会员打卡页一次，自动捕获新的 CK");
            return;
        }
    }
    if (!signRes.json || signRes.json.success === false) {
        const msg = pddRespMsg(signRes.json) || ("HTTP " + signRes.status);
        const code = pddRespCode(signRes.json);
        if (/已打卡|已签到|已签|重复/.test(msg)) {
            pddNotify("今日已打卡", (pddSummary(before) ? pddSummary(before) + "\n" : "") + msg);
            pddSaveDaily("已打卡（增量未知）", "已打卡", pddSummary(before).replace(/\n/g, " · "));
            st.lastRunDate = pddToday();
            st.lastResult = "signed";
            pddSaveMerged(st);
            return;
        }
        pddNotifyFail(pddIsRisk(signRes.json) ? "打卡被风控" : "打卡失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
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
    pddNotify("拼多多打卡成功", lines.join("\n") || "打卡完成");
    // 今日获得只写真增量(积分差),无增量写已打卡增量未知,不拿总积分/余额顶
    const delta=(after.point!==null&&before.point!==null)?after.point-before.point:null;
    pddSaveDaily(delta!==null&&delta>0?("+"+delta+" 积分"):"已打卡（增量未知）", "打卡成功", lines.join(" · "));

    st.lastRunDate = pddToday();
    st.lastResult = "signed";
    pddClearCkInvalidOn(st);
    pddSaveMerged(st);
}

// ===== v1.2.0 消费券自动点亮（移植上游，请求/等待套自有限时）=====
const PDD_LIGHT_INDEX = "/brand-sega/special-sale-coupon/index";
const PDD_LIGHT_START = "/brand-sega/light-up/start_task";
const PDD_LIGHT_END = "/brand-sega/light-up/end_task";
const PDD_LIGHT_MAX_WAIT = 55;
const PDD_LIGHT_STATUS_TEXT = {20:"可点亮",21:"点亮中",22:"今日已点亮",23:"可点亮",24:"已达标待兑换",25:"点亮失败",26:"已兑换",27:"已兑换",28:"需解锁",29:"需解锁",30:"版本不支持",40:"待领券",41:"补券中",99:"设备限制"};
const PDD_LIGHT_DONE = ["lit","already","full","unavailable","terminal"];
const PDD_LIGHT_KEY = "pdddk_egern_light_v1";
let PDD_IS_CRON = false;

function pddLightEncryptOf(st) { return st.lightEncrypt || st.encryptAccessFrom || ""; }
function pddLightPayload(st, extra, enc) {
    const body = { isPostRisk: true };
    const af = st.lightAccessFrom || st.accessFrom;
    if (af) body.access_from = af;
    const e = enc !== undefined ? enc : pddLightEncryptOf(st);
    if (e) body.encrypt_access_from = e;
    return Object.assign(body, extra || {});
}
async function pddFetchPage(url, st) {
    const headers = {
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9",
        "Referer": "https://m.pinduoduo.net/index.html",
        "User-Agent": st.ua || PDD_DEFAULT_UA,
        "Cookie": pddBuildCookie(st)
    };
    const pageEtag = pddEtagOf(st);
    if (pageEtag) headers["ETag"] = pageEtag;
    const budget = pddRequestBudgetMs("点亮页面请求");
    return pddWithTimeout((async () => {
        const resp = await CTX.http.get(url, { headers: headers, timeout: budget, redirect: "follow" });
        return { status: resp.status, body: await resp.text() };
    })(), budget, "点亮页面请求");
}
function pddExtractLightEncrypt(html) {
    const str = String(html || "");
    const m = str.match(/"encrypt_access_from"\s*:\s*"([^"]+)"/);
    if (m) return m[1];
    const m2 = str.match(/encrypt_access_from(?:=|%3D)([^&"'\\]+)/i);
    if (m2) { try { return decodeURIComponent(m2[1]); } catch (e) { return m2[1]; } }
    return "";
}
async function pddRefreshLightEncrypt(st) {
    if (!st.bsPageUrl) return "";
    const res = await pddFetchPage(st.bsPageUrl, st);
    if (!res || res.status !== 200) return "";
    const enc = pddExtractLightEncrypt(res.body);
    if (enc && enc !== st.lightEncrypt) { st.lightEncrypt = enc; pddSaveMerged(st); }
    return enc || "";
}
function pddLightUnwrap(json) {
    const root = (json && (json.result || json.data)) || {};
    if (root && typeof root === "object" && root.data && typeof root.data === "object") return { outer: root, data: root.data };
    return { outer: root || {}, data: root || {} };
}
async function pddLightIndex(st, enc) {
    const res = await pddPost(st, PDD_LIGHT_INDEX, pddLightPayload(st, { access_from: st.lightAccessFrom || st.accessFrom || "home" }, enc));
    const json = res.json;
    const root = (json && (json.result || json.data)) || {};
    const lm = pddVal(root, ["light_up_module", "lightUpModule"]) || {};
    return { res: res, json: json,
        ok: !!(json && json.success !== false && !pddIsAuthFail(json)),
        auth: pddIsAuthFail(json),
        status: pddNum(pddVal(lm, ["activity_status", "activityStatus"]), -1),
        cur: pddNum(pddVal(lm, ["current_num", "currentNum"]), -1),
        target: pddNum(pddVal(lm, ["target_num", "targetNum"]), -1),
        text: String(pddVal(lm, ["narrow_style_text", "narrowStyleText"]) || "") };
}
async function pddLightStart(st) {
    const res = await pddPost(st, PDD_LIGHT_START, pddLightPayload(st));
    const u = pddLightUnwrap(res.json);
    return { res: res, json: res.json, auth: pddIsAuthFail(res.json),
        code: pddNum(pddVal(u.outer, ["code"]), null),
        msg: String(pddVal(u.outer, ["msg"]) || pddRespMsg(res.json) || ""),
        status: pddNum(pddVal(u.data, ["status"]), -1),
        toast: String(pddVal(u.data, ["toast"]) || ""),
        taskId: pddVal(u.data, ["taskId", "task_id"]),
        duration: pddNum(pddVal(u.data, ["taskDuration", "task_duration"]), NaN) };
}
async function pddLightEnd(st, taskId) {
    const res = await pddPost(st, PDD_LIGHT_END, pddLightPayload(st, { task_id: taskId }));
    const u = pddLightUnwrap(res.json);
    return { res: res, json: res.json, auth: pddIsAuthFail(res.json),
        code: pddNum(pddVal(u.outer, ["code"]), null),
        msg: String(pddVal(u.outer, ["msg"]) || pddRespMsg(res.json) || ""),
        status: pddNum(pddVal(u.data, ["status"]), -1),
        toast: String(pddVal(u.data, ["toast"]) || ""),
        allSuccess: !!(pddVal(u.data, ["allSuccess", "all_success"]) === true),
        failCode: pddVal(u.data, ["failCode", "fail_code"]) };
}
function pddLightProgress(idx) {
    if (idx && idx.cur >= 0 && idx.target > 0) return "点亮进度：" + idx.cur + "/" + idx.target;
    return "";
}
function pddMarkLight(result, note) {
    try {
        const st = pddLoad();
        st.lightRunDate = pddToday(); st.lightResult = result; pddSaveMerged(st);
        // 点亮结果独立落盘(审计): 打卡未收尾/无daily时小组件也能看到,不依附daily.extra
        const t=new Date(); const z=n=>String(n).padStart(2,"0");
        CTX.storage.setJSON(PDD_LIGHT_KEY,{date:pddToday(),result:result,note:note||"",
          updatedAt:pddToday()+" "+z(t.getHours())+":"+z(t.getMinutes())});
        const d = CTX.storage.getJSON(PDD_DAILY_KEY);
        if (d && d.date === pddToday()) {
            const base=String(d.extra||"").replace(/\s*·\s*消费券[^·]*/g,"").replace(/^消费券[^·]*/,"");
            d.extra = ((base ? base + " · " : "") + "消费券" + note).slice(0, 120);
            CTX.storage.setJSON(PDD_DAILY_KEY, d);
        }
    } catch (_) {}
}
function pddLightDoneToday() {
    try { const st = pddLoad();
        return st.lightRunDate === pddToday() && PDD_LIGHT_DONE.indexOf(st.lightResult) >= 0;
    } catch (_) { return false; }
}
async function pddLightSleep(ms) {
    const cap = Math.max(0, Math.min(ms, pddRemainingMs() - PDD_FINISH_RESERVE_MS));
    if (cap > 0) await pddSleep(cap);
}
async function pddLightUpCron() {
    const st = pddLoad();
    if (!st.token || !st.uid) return;
    if (pddLightDoneToday()) { pddLog("点亮：今日已收尾，跳过"); return; }
    let enc = pddLightEncryptOf(st);
    let encSource = st.lightEncrypt ? "页面" : (st.encryptAccessFrom ? "旧缓存" : "无");
    if (!st.lightEncrypt && st.bsPageUrl) {
        try { const fetched = await pddRefreshLightEncrypt(st);
            if (fetched) { enc = fetched; encSource = "自动获取"; }
        } catch (e) { pddLog("点亮：获取入口参数失败：" + pddError(e)); }
    }
    let idx;
    try { idx = await pddLightIndex(st, enc); }
    catch (e) { pddNotifyFail("消费券点亮失败", "查询状态失败：" + pddError(e)); return; }
    // 设备限制误判修复（上游 v1.2.0）：99/28/无模块先刷新入口参数再查，仍 99 间隔 4 秒重试
    if (idx.ok && (idx.status === 99 || idx.status === 28 || idx.status === -1) && st.bsPageUrl) {
        let fresh = "";
        try { fresh = await pddRefreshLightEncrypt(st); }
        catch (e) { pddLog("点亮：刷新入口参数失败：" + pddError(e)); }
        if (fresh && fresh !== enc) {
            enc = fresh; encSource = "自动刷新";
            try { idx = await pddLightIndex(st, enc); }
            catch (e) { pddNotifyFail("消费券点亮失败", "查询状态失败：" + pddError(e)); return; }
        }
    }
    for (let attempt = 1; attempt <= 2; attempt++) {
        if (idx.ok && idx.status === 99 && enc) {
            pddLog("点亮：设备限制（99），4 秒后重试（" + attempt + "/2）");
            await pddLightSleep(4000);
            try { idx = await pddLightIndex(st, enc); }
            catch (e) { pddNotifyFail("消费券点亮失败", "查询状态失败：" + pddError(e)); return; }
        } else break;
    }
    pddLog("点亮状态=" + idx.status + "（" + (PDD_LIGHT_STATUS_TEXT[idx.status] || "未知") + "），进度=" + idx.cur + "/" + idx.target + "，encrypt=" + (enc ? "有" : "无") + "，来源=" + encSource);
    if (idx.auth) { pddAuthFailed = true; return; }
    if (!idx.ok) {
        const code = pddRespCode(idx.json);
        const msg = pddRespMsg(idx.json) || ("HTTP " + (idx.res && idx.res.status));
        pddNotifyFail("消费券查询失败", (code !== null ? "错误码：" + code + "\n" : "") + msg);
        return;
    }
    if (idx.status === 22) { pddLog("点亮：今日已点亮"); pddMarkLight("already", "今日已点亮"); return; }
    if (idx.status < 0) {
        pddLog("点亮：未返回点亮模块，body=" + String((idx.res && idx.res.body) || "").slice(0, 240));
        pddNotifyFail("消费券点亮不可用", enc ? "接口未返回点亮模块，账号可能未参与该活动" : "未获取到点亮活动，请打开拼多多 → 百亿补贴 → 消费券页一次再运行");
        if (enc) pddMarkLight("unavailable", "不可用");
        return;
    }
    if (idx.status === 99) {
        if (!enc) pddNotifyFail("消费券点亮缺少入口参数", "请打开拼多多 → 百亿补贴 → 消费券页一次，再运行任务");
        else { pddLog("点亮：设备限制（99），落终态");
            pddMarkLight("terminal", "今日不可点亮（设备限制99）");
            pddNotifyFail("消费券点亮未完成", "设备限制（99）：同一设备仅限一个账号，或接口临时限流，请稍后再试"); }
        return;
    }
    if ((idx.status === 28 || idx.status === 29) && !enc) {
        pddNotifyFail("消费券点亮缺少入口参数", "请打开拼多多 → 百亿补贴 → 消费券页一次，再运行任务");
        return;
    }
    if (idx.status !== 20 && idx.status !== 23) {
        // 不可点亮终态落终态(审计): 当天不再每30分钟重试+刷通知
        const note=(PDD_LIGHT_STATUS_TEXT[idx.status]||("状态"+idx.status))+(idx.target>0?" "+idx.cur+"/"+idx.target:"");
        if ([24, 26, 27].indexOf(idx.status) >= 0) pddMarkLight("full", note);
        else pddMarkLight("terminal", "今日不可点亮（"+note+"）");
        pddLog("点亮：当前不可点亮（" + idx.status + "），已落终态");
        return;
    }
    if (idx.target > 0 && idx.cur >= idx.target) {
        pddLog("点亮：已集满 " + idx.cur + "/" + idx.target);
        pddMarkLight("full", "已集满");
        return;
    }
    let start;
    try { start = await pddLightStart(st); }
    catch (e) { pddNotifyFail("消费券点亮失败", "开始任务失败：" + pddError(e)); return; }
    pddLog("start_task status=" + start.status + " code=" + start.code + " duration=" + start.duration);
    if (start.auth) { pddAuthFailed = true; return; }
    if (start.status !== 0 || !start.taskId) {
        const reason = start.toast || start.msg || ("status=" + start.status);
        pddNotifyFail("消费券点亮失败", "开始任务未成功" + (start.code !== null && start.code !== undefined ? "（" + start.code + "）" : "") + "\n" + reason);
        return;
    }
    const taskId = String(start.taskId);
    let secs = isFinite(start.duration) && start.duration > 0 ? Math.ceil(start.duration) : 0;
    if (secs > PDD_LIGHT_MAX_WAIT) secs = PDD_LIGHT_MAX_WAIT;
    // 等待不得吃穿内部总时限：剩余不够就按剩余等，end_task 仍要留请求预算
    const waitMs = secs > 0 ? (secs + 1) * 1000 : 300;
    const waitCap = pddRemainingMs() - PDD_FINISH_RESERVE_MS - 20000;
    if (waitMs > waitCap) pddLog("点亮：等待按剩余时限截断");
    await pddLightSleep(Math.min(waitMs, Math.max(0, waitCap)));
    let end = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
        try { end = await pddLightEnd(st, taskId); }
        catch (e) {
            pddLog("end_task 第 " + attempt + " 次请求异常：" + pddError(e));
            if (attempt < 3) { await pddLightSleep(2000); continue; }
            pddNotifyFail("消费券点亮失败", "完成任务失败：" + pddError(e));
            return;
        }
        pddLog("end_task 第 " + attempt + " 次：status=" + end.status + " code=" + end.code + " allSuccess=" + end.allSuccess);
        if (end.auth) { pddAuthFailed = true; return; }
        if (end.status === 0) break;
        if (attempt < 3) await pddLightSleep(2000);
    }
    await pddLightSleep(800);
    let after = null;
    try { after = await pddLightIndex(st); } catch (e) { pddLog("点亮复查失败：" + pddError(e)); }
    if (end && end.status === 0) {
        const lines = [];
        if (end.toast) lines.push(end.toast);
        lines.push("本次浏览：" + secs + " 秒");
        const prog = pddLightProgress(after);
        if (prog) lines.push(prog);
        if (end.allSuccess || (after && after.target > 0 && after.cur >= after.target)) lines.push("已集满，可到消费券页兑换");
        pddNotify("消费券点亮成功", lines.join("\n"));
        pddMarkLight("lit", "点亮成功" + (prog ? " " + prog.replace("点亮进度：", "") : ""));
    } else {
        const lines = [];
        const failCode = end ? end.code : null;
        const failMsg = (end && (end.toast || end.msg)) || "";
        if (failCode !== null && failCode !== undefined) lines.push("错误码：" + failCode);
        if (failMsg) lines.push(failMsg);
        const prog = pddLightProgress(after);
        if (prog) lines.push(prog);
        pddNotifyFail("消费券点亮失败", lines.join("\n") || "完成任务未成功");
    }
}

async function pddCron() {
    pddAuthFailed = false;
    if (!pddTodayDone()) await pddSignCron();
    else pddLog("打卡今日已收尾，只跑消费券点亮");
    if (pddAuthFailed) return;
    try { await pddLightUpCron(); }
    catch (e) {
        pddLog("消费券点亮异常：" + pddError(e));
        if (e && e.code === "PDD_TIMEOUT") throw e;
        pddNotifyFail("消费券点亮异常", pddError(e));
    }
    // 点亮鉴权失效且打卡刚成功：失效才刷新 CK 一次，再重试点亮（先签后刷新）
    if (pddAuthFailed) {
        const st = pddLoad();
        if (st.token && await pddRefreshToken(st)) {
            pddAuthFailed = false;
            try { await pddLightUpCron(); }
            catch (e) { pddLog("刷新后点亮异常：" + pddError(e)); }
        }
        if (pddAuthFailed) { pddMarkCkInvalid(); pddNotifyFail("拼多多 CK 已失效", "自动刷新也失败，请打开拼多多 App 或百亿补贴会员打卡页一次，自动捕获新的 CK"); }
    }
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
  if (pddTodayDone() && pddLightDoneToday()) return false;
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
    const isCron = !!ctx.cron; PDD_IS_CRON = isCron;
    if (isCron && !pddCronDue()) return undefined;
    // 今日成功节流对定时和手动一视同仁：已收尾就不再发请求（手动只回一句状态）。
    const done = pddTodayDone();
    if (done && pddLightDoneToday()) {
        pddLog("今日已收尾（" + done + "），跳过");
        if (!isCron) pddNotify("今日已打卡", "今天打卡与消费券点亮已完成（" + done + "），不再重复请求");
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
        PDD_NOTIFY_QUEUE = []; // 本轮打卡+点亮通知排队，收尾合并一条
        await pddWithTimeout(pddCron(), PDD_INTERNAL_DEADLINE_MS, "打卡整体");
    } catch (e) {
        pddLog("cron 异常：" + pddError(e));
        if (e && e.code === "PDD_TIMEOUT") {
            // 整体兜底触发说明底层还有一步没回来：保留锁到 TTL 防叠跑，
            // 30 分钟尝试节流后补签重试。
            keepLock = true;
            pddNotifyFail("打卡超时", "已在内部时限内收尾，稍后自动补签重试");
        } else {
            pddNotifyFail("打卡异常", pddError(e));
        }
    } finally {
        pddFlushNotify(); // 合并本轮通知只弹一条（含超时/异常通知）
        PDD_DEADLINE_AT = 0;
        if (!keepLock) pddReleaseLock(lockId);
    }
    return undefined;
}
