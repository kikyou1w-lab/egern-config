// QQ音乐 签到与金币领奖（Egern 版）
// 移植自 ZenmoFeiShi/Qx qqmusic.js v2.0.1（2026-12-19 版，圈X脚本），业务逻辑照搬，
// 仅把圈X API 换成 Egern 的 ctx：$request -> ctx.request，$task.fetch -> ctx.http.post，
// $prefs -> ctx.storage，$notify -> ctx.notify。CK 通知只首次弹、重复更新静默。
// 用法：装模块、开解密信任证书（MITM 含 u6.y.qq.com），打开 QQ音乐进金币签到页抓 CK；
// 每5分钟检查：签到、领可领金币、抽奖，只领已可领奖励。老板2027-01-01亲定5分钟
// 跑一次：cron每5分钟触发、脚本不跳轮（旧版25分钟成功节流+失败退避已拆，实测把
// 轮次拖成约30分钟一次）；不可领静默跳过，只节流重复异常通知，金币到账照记小组件
// 并弹通知。所有网络与抓CK读体都有硬时限，不无限挂起。
// 红包雨移植自 MaYIHEI/paperclip qqmusic.js（2026-12-11.r2）：时段 0/8/12/16/20/22 点、
// 每时段 :05 后只跑一次（时段落盘防重复，合集版已硬关不重复跑），先查 Raining 的
// restChance，不可领/查不到静默跳过，可领才 IncrChance+DrawPrizes（最多6次），
// 成功才通知并计金币，领取失败每天最多通知一次。手动运行随时可查一次红包雨。
let CTX = null;
let REQ = { url: '', headers: {}, body: '' };
function prefsGet(key) { try { return CTX.storage.get(key); } catch (e) { return null; } }
function prefsSet(value, key) { try { CTX.storage.set(key, String(value)); return true; } catch (e) { return false; } }
function prefsRemove(key) { try { CTX.storage.delete(key); } catch (e) {} }
function notify3(title, subtitle, body) {
    try { CTX.notify({ title: title, subtitle: subtitle || '', body: body || '', sound: true, duration: 8 }); } catch (e) {}
}
// 硬时限竞速：底层 promise 无取消接口时至少保证本层按时收尾，不无限挂起。
function withTimeout(promise, ms, message) {
    if (typeof setTimeout !== 'function') return Promise.resolve(promise);
    return new Promise((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
            if (settled) return;
            settled = true;
            reject(problem(message, 'network'));
        }, Math.max(1, ms));
        Promise.resolve(promise).then(value => {
            if (settled) return;
            settled = true;
            if (typeof clearTimeout === 'function') clearTimeout(timer);
            resolve(value);
        }, error => {
            if (settled) return;
            settled = true;
            if (typeof clearTimeout === 'function') clearTimeout(timer);
            reject(error);
        });
    });
}
async function taskFetch(opts, timeoutMs) {
    // 发请求与读响应体共用同一预算：resp.text() 挂起也不能拖过预算。
    const budget = Math.max(1, Math.min(9000, Number(timeoutMs) || 9000));
    const begin = Date.now();
    const resp = await withTimeout(
        CTX.http.post(opts.url, { headers: opts.headers, body: opts.body, timeout: budget, redirect: 'manual', credentials: 'omit' }),
        budget, '请求超时，结果待核对');
    const left = budget - (Date.now() - begin);
    if (left <= 0) throw problem('请求超时，结果待核对', 'network');
    const body = await withTimeout(resp.text(), left, '请求超时，结果待核对');
    return { statusCode: resp.status, body: body };
}
const VERSION = '2.0.1';
const INTERVAL = 2000;
const WINDOW_MS = 50000;
const LOCK = 'qqmusic_qx_lock';
const QK = 'qqmusic_qx_data';
const QLOG = 'qqmusic_qx_logs';
const QTHROTTLE = 'qqmusic_qx_throttle';
const QRAIN = 'qqmusic_qx_rain';
const RAIN_KEY = '1joIuy';
const RAIN_HOURS = [0, 8, 12, 16, 20, 22];
// 锁 120 秒与模块 timeout 120 对齐：正常收尾在 finally 删锁，被系统杀掉时锁也不会
// 早于模块超时过期而放进并发轮次；cron 间隔 5 分钟，下一轮时残锁必已过期。
const LOCK_MS = 120000;
// 不跳轮：每5分钟 cron 都真跑。只节流重复异常通知（同签名30分钟一次），
// 金币到账/抽奖/签到结果不受通知节流、照常弹并记小组件。
const NOTIFY_THROTTLE_MS = 30 * 60 * 1000;
const NO_CK_NOTIFY_MS = 6 * 60 * 60 * 1000;
let started = 0, lease = '', day = '';
const MINI = 'https://u.y.qq.com/cgi-bin/musicu.fcg';
const APP = 'https://u6.y.qq.com/cgi-bin/musics.fcg';

function businessDay() {
    return new Date(Date.now() + 28800000).toISOString().slice(0, 10);
}

function text(value) {
    return String(value || '').replace(/https?:\/\/[^\s]+/gi, '[链接]').replace(/(?:cookie|authst|authorization|token|musickey|qm_keyst|refresh_key|uin|openid|sign=|bearer)[\s\S]*/gi, '[已隐藏]').replace(/[a-zA-Z0-9_=-]{19,}|\d{7,}/g, '…').replace(/[\r\n\t]+/g, ' ').slice(0, 96);
}

function qlog(stage, msg) {
    const line = new Date(Date.now()+28800000).toISOString().slice(0,19).replace('T',' ') + ' [' + stage + '] ' + msg;
    console.log('[QQMusic] ' + line);
    try {
        const old = read(QLOG, []);
        write(QLOG, (Array.isArray(old) ? old.slice(-199) : []).concat(line));
    } catch (_) {}
}

function number(x) {
    if (typeof x === 'number' && Number.isFinite(x)) return x;
    return typeof x === 'string' && /^-?\d+$/.test(x) && Number.isFinite(Number(x)) ? Number(x) : null;
}

function problem(message, kind) {
    const e = new Error(message);
    e.qq = true;
    e.kind = kind || 'failed';
    return e;
}

function errText(e) {
    return e && e.qq ? e.message : '运行异常，未确认结果';
}

function decode(response, business) {
    const req = response && response.req_0;
    const value = req && req.data;
    const top = number(response && response.code), code = number(req && req.code);
    const ret = number(value && (value.retCode !== undefined ? value.retCode : value.RetCode !== undefined ? value.RetCode : value.ret));
    if (top !== 0 || code !== 0 || !value || typeof value !== 'object' || (ret !== null && ret !== 0) || (business && ret !== 0)) {
        const msg = text(value && (value.retMsg || value.RetMsg) || req && req.msg);
        const detail = [top,code,ret].map(n => n === null ? '缺失' : n).join('/');
        throw problem('接口返回 ' + detail + (msg ? ' ' + msg : ''));
    }
    return value;
}

function remaining() { return WINDOW_MS - (Date.now() - started); }

function guard(data) {
    if (String(prefsGet(LOCK)) !== lease || businessDay() !== day) throw problem('运行锁变化或已跨日，留到下轮', 'stop');
    const current = read(QK, null);
    if (!current || !current.authst) throw problem('登录状态已被清除，留到下轮', 'stop');
    // 换了账号才需要整轮重跑（run 里自动重跑一次，不报异常）；同一账号只是
    // 运行中途抓CK更新了凭证（老板打开QQ音乐签到页就会刷新），直接切新凭证
    // 继续本轮。旧版一律抛「登录状态发生变化」中止，余额查询被跳过不显示。
    if (String(current.uin) !== String(data.uin)) throw problem('登录账号已切换', 'login');
    if (current.authst !== data.authst) {
        data.authst = current.authst;
        if (current.refresh_key) data.refresh_key = current.refresh_key;
        if (current.login_type) data.login_type = current.login_type;
        if (current.act_id) data.act_id = current.act_id;
        if (current.scene_id) data.scene_id = current.scene_id;
        data.updated_at = current.updated_at || Date.now();
        qlog('凭证', '运行中登录状态已更新，已自动切换新凭证继续本轮');
    }
}

async function pause(label) {
    if (typeof setTimeout !== 'function') throw problem('运行环境不支持定时器，已停止', 'stop');
    if (remaining() < INTERVAL + 2500) throw problem('本轮时间预算已用完，未处理项下轮重新查询', 'later');
    qlog('等待', label + ' · 2 秒');
    await new Promise(resolve => setTimeout(resolve, INTERVAL));
}

function fetchJSON(url, body, cookie) {
    if (remaining() < 1000) throw problem('未请求，时间不足，留到下轮', 'later');
    const headers = { 'Content-Type':'application/x-www-form-urlencoded', 'User-Agent':UA, 'Accept':'application/json' };
    if (cookie) headers.Cookie = cookie;
    const budget = Math.min(9000, remaining());
    return new Promise((resolve,reject) => {
        let settled = false;
        const timer = setTimeout(() => finish(problem('请求超时，结果待核对', 'network')), budget);
        function finish(error, result) {
            if (settled) return;
            settled = true;
            if (typeof clearTimeout === 'function') clearTimeout(timer);
            if (error) reject(error); else resolve(result);
        }
        taskFetch({url,method:'POST',headers,body:typeof body === 'string' ? body : JSON.stringify(body),opts:{hints:false,redirection:false}}, budget).then(r => {
            const code = number(r && r.statusCode);
            if (!code || code < 200 || code >= 300) {
                const halt = [401,403,429].includes(code);
                finish(problem('HTTP ' + (code || '未知'), halt ? 'stop' : 'network'));
                return;
            }
            try { finish(null,JSON.parse(r.body)); } catch (_) { finish(problem('响应不是有效 JSON', 'network')); }
        }, e => finish(e && e.qq ? e : problem('网络异常，结果待核对', 'network')));
    });
}

const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) MicroMessenger/8.0 miniProgram";

function read(key, fallback) {
    try {
        const value = prefsGet(key);
        return value ? JSON.parse(value) : fallback;
    } catch (e) {
        return fallback;
    }
}

function write(key, value) {
    return prefsSet(JSON.stringify(value), key);
}

function cookieMap(headers) {
    const result = {};
    const names = Object.keys(headers || {});
    for (const name of names) {
        if (name.toLowerCase() !== "cookie") continue;
        const parts = String(headers[name] || "").replace(/cookie\s*:\s*/gi, "").split(";");
        for (const part of parts) {
            const index = part.indexOf("=");
            if (index > 0) result[part.slice(0, index).trim()] = part.slice(index + 1).trim();
        }
    }
    return result;
}

function requestParts(body) {
    try {
        const data = JSON.parse(body || "{}");
        return Object.keys(data).filter(k => /^req_?\d+$/.test(k)).map(k => data[k]).filter(Boolean);
    } catch (e) {
        return [];
    }
}

async function capture() {
    const url = String(REQ.url || '');
    if (!url.startsWith(APP + '?') || !/[?&]_webcgikey=GetSignInSummary(?:_[A-Za-z0-9_]+)?(?:&|$)/.test(url)) return;
    const cookie = cookieMap(REQ.headers);
    const parts = requestParts(REQ.body);
    const authst = cookie.qm_keyst || cookie.qqmusic_key || "";
    const uin = String(cookie.uin || cookie.wxuin || "").replace(/^o/, "");
    if (!parts.some(x => x.method === 'GetSignInSummary')) return;
    const state = read(QK, {}) || {};
    const old = String(state.uin || '') === uin ? state : {};
    if (authst && /^\d+$/.test(uin)) {
        const summary = parts.find(x => x.method === "GetSignInSummary");
        const taskList = parts.find(x => x.method === "GetSignInTaskList");
        const data = {
            uin,
            authst,
            refresh_key: cookie.refresh_key || old.refresh_key || "",
            login_type: cookie.tmeLoginType || old.login_type || "1",
            act_id: summary && summary.param && summary.param.ActID || old.act_id || "Z25hHGi",
            scene_id: taskList && taskList.param && taskList.param.ScenesID || old.scene_id || "2",
            updated_at: Date.now()
        };
        for (const field of ['last_daily','last_refresh_day','lottery_daily','lottery_sign']) if (old[field]) data[field] = old[field];
        const changed = old.authst !== data.authst || old.refresh_key !== data.refresh_key;
        const isFirstCK = !old.authst;
        if (write(QK, data) === false) throw problem('登录状态保存失败');
        if (isFirstCK) notify3('QQ音乐 · ' + VERSION, 'CK 获取成功', '登录凭证已自动保存，每5分钟自动签到领金币');
        qlog("凭证", changed ? "登录材料已更新" : "登录材料已校验");
        qlog("凭证", data.refresh_key ? "自动续期材料完整" : "缺少 refresh_key");
    }
}

function appComm(data, ct, cv, mesh) {
    return {
        g_tk: hash33(data.authst),
        uin: Number(data.uin),
        format: "json",
        inCharset: "utf-8",
        outCharset: "utf-8",
        notice: 0,
        platform: "h5",
        needNewCode: 1,
        ct: ct === undefined ? 23 : ct,
        cv: cv === undefined ? 0 : cv,
        mesh_devops: mesh || "DevopsBase"
    };
}

async function appPost(data, method, requests, options) {
    if (MUTATIONS[method]) await pause(MUTATIONS[method]);
    guard(data);
    const list = Array.isArray(requests) ? requests : [requests];
    const opts = options || {};
    const payload = { comm: appComm(data, opts.ct, opts.cv, opts.mesh) };
    list.forEach((req, index) => payload["req_" + index] = req);
    const body = JSON.stringify(payload);
    const url = APP + "?_webcgikey=" + encodeURIComponent(method) + "&_=" + Date.now() + "&sign=" + zzcSign(body);
    return fetchJSON(url, body, "uin=o" + data.uin + "; qm_keyst=" + data.authst);
}

async function refreshKey(data) {
    if (!data.refresh_key) return { ok: false, message: "缺少 refresh_key" };
    qlog("续期", "开始刷新 musickey");
    const response = await fetchJSON(MINI, {
        comm: {
            ct: 24,
            cv: 0,
            format: "json",
            tmeAppID: "qqmusic",
            tmeLoginType: data.login_type || "1",
            uin: Number(data.uin),
            authst: data.authst
        },
        req1: {
            module: "music.login.LoginServer",
            method: "Login",
            param: {
                str_musicid: data.uin,
                musicid: Number(data.uin),
                musickey: data.authst,
                refresh_key: data.refresh_key,
                loginMode: 2
            }
        }
    });
    const req = response.req1 || response.req_0;
    const result = req && req.data;
    if (response.code === 0 && req && req.code === 0 && result && result.musickey) {
        guard(data);
        data.authst = result.musickey;
        if (result.refresh_key) data.refresh_key = result.refresh_key;
        data.updated_at = Date.now();
        const state = {};
        for (const key of ['uin','authst','refresh_key','login_type','act_id','scene_id','updated_at','last_daily','lottery_daily','lottery_sign','last_refresh_day']) {
            if (data[key] !== undefined) state[key] = data[key];
        }
        if (write(QK, state) === false) throw problem('续期成功但本机未保存','stop');
        const days = Math.round(Number(result.keyExpiresIn || 0) / 86400);
        qlog("续期", "成功，约 " + days + " 天有效");
        return { ok: true, days };
    }
    const message = '续期被拒绝 code=' + number(req && req.code !== undefined ? req.code : response.code);
    qlog("续期", message);
    return { ok: false, message };
}

async function signState(data, actID) {
    const activity = actID || data.act_id || "Z25hHGi";
    const response = await appPost(data, "GetSignInSummary_GetSignInTaskList", [{
        module: "music.actCenter.ActCenterSignNewSvr",
        method: "GetSignInSummary",
        param: { ActID: activity }
    }, {
        module: "music.actCenter.ActCenterSignNewSvr",
        method: "GetSignInTaskList",
        param: { ActID: activity, ScenesID: data.scene_id || "2" }
    }]);
    const summary = response.req_0;
    const tasks = response.req_1;
    if (response.code !== 0 || !summary || summary.code !== 0 || !tasks || tasks.code !== 0) throw problem('签到查询失败：' + [number(response.code),number(summary && summary.code),number(tasks && tasks.code)].join('/'));
    const summaryData = summary.data || {};
    const taskData = tasks.data || {};
    if (summaryData.retCode !== 0 || taskData.retCode !== 0) throw problem('签到状态异常：' + number(summaryData.retCode || taskData.retCode));
    const list = (taskData.TaskListInfo || {}).TaskList || {};
    return {
        info: taskData.Info || summaryData.Info || {},
        tasks: Object.assign({}, list.ContinueTaskList || {}, list.MonthTaskList || {}, list.WeekTaskList || {}, list.YearTaskList || {}, list.AccTaskList || {}, list.ByDayTaskList || {})
    };
}

const MUTATIONS = {SignIn:'签到', AwardPrize:'领取签到奖励', UserCoinLottery:'抽奖'};

function storeDay(data, field) {
    guard(data);
    const state = read(QK, {});
    data[field] = state[field] = day;
    if (write(QK, state) === false) throw problem('签到记录保存失败，请检查本机存储', 'stop');
}

async function dailySign(data, actID) {
    const activity = actID || data.act_id || 'Z25hHGi';
    let state = await signState(data, activity), signed = false, count = 0;
    const signedFlag = state.info.IsSignIn;
    if (![true,false,0,1,'0','1'].includes(signedFlag)) throw problem('签到状态不明，未提交');
    if (!Number(signedFlag)) {
        const response = await appPost(data, 'SignIn', {
            module:'music.actCenter.ActCenterSignNewSvr', method:'SignIn',
            param:{ActID:activity, ScenesID:data.scene_id || '2'}
        });
        const result = decode(response, true);
        if (!result.Info || Number(result.Info.IsSignIn) !== 1) throw problem('签到回执未确认');
        signed = true;
        state = await signState(data, activity);
    }
    const seen = new Set();
    for (const task of Object.values(state.tasks)) {
        if (!task || number(task.State) !== 2 || !task.ID || seen.has(String(task.ID))) continue;
        seen.add(String(task.ID));
        const response = await appPost(data, 'AwardPrize', {
            module:'music.actCenter.ActCenterSignNewSvr', method:'AwardPrize',
            param:{ActID:activity,TaskID:task.ID}
        });
        const item = response && response.req_0;
        if (item && item.data && number(item.data.retCode) === 100004) {
            const fresh = await signState(data,activity);
            const same = Object.values(fresh.tasks).find(x => x && String(x.ID) === String(task.ID));
            if (!same || number(same.State) !== 1) throw problem('签到奖励状态待核对（100004）');
            continue;
        }
        decode(response, true);
        count++;
        qlog('签到', '奖励已领取：' + (text(task.Name) || '签到奖励'));
    }
    return (signed ? '签到成功' : '今日已签到') + (count ? '，领取签到奖励 ' + count + ' 次' : '');
}

async function lottery(data, stats) {
    const play = { Param:1, Playid:'PR-Lottery-20240408-33489273491' };
    if (data.act_id !== 'Z156KEu' && !today(data.lottery_sign)) {
        stats.daily.push('抽奖活动：' + await dailySign(data, 'Z156KEu'));
        storeDay(data, 'lottery_sign');
    }
    let prior = Infinity;
    while (true) {
        const response = await appPost(data, 'GetCoinUserInfo', {
            module:'music.actCenter.CoinLotterySvr',method:'GetCoinUserInfo',param:play
        }, {mesh:'DevopsLiaoyu'});
        const result = decode(response, false);
        const left = number(result.lotteryRemain);
        if (left === null || left < 0 || !Number.isInteger(left)) throw problem('抽奖剩余次数未知');
        if (!left) break;
        if (left >= prior) throw problem('抽奖剩余次数未减少，暂停处理');
        prior = left;
        const raw = await appPost(data,'UserCoinLottery',{
            module:'music.actCenter.CoinLotterySvr',method:'UserCoinLottery',param:play
        },{mesh:'DevopsLiaoyu'});
        const gift = decode(raw,false);
        if (number(gift.ret) !== 0) throw problem('抽奖结果未确认');
        stats.draws++;
        try {
            const g = typeof gift.lotteryGift === 'string' ? JSON.parse(gift.lotteryGift) : gift.lotteryGift;
            for (const row of g && Array.isArray(g.results) ? g.results : []) {
                const name = text(row && row.info && row.info.prizeName);
                if (name) stats.gifts.push(name + '×' + (number(row.num) || 1));
            }
        } catch (_) { qlog('抽奖','回执成功，奖品详情不可读'); }
    }
    storeDay(data, 'lottery_daily');
    qlog('抽奖', '剩余 0 次，本轮抽取 ' + stats.draws + ' 次');
}

// 红包雨（上游 MaYIHEI/paperclip 同接口同参数）：cron 只在时段小时 :05 后跑、
// 每时段落盘标记只跑一次；手动运行随时查一次（时段内 :05 后也标记，防 cron 重复）。
function rainSlotFor(now, isCron) {
    const hour = now.getHours();
    if (RAIN_HOURS.includes(hour)) return now.getMinutes() >= 5 ? String(hour) : (isCron ? '' : 'manual');
    return isCron ? '' : 'manual';
}

function rainSucceeded(res) {
    const req = res && res.req_0;
    if (!res || res.code !== 0 || !req || req.code !== 0) return false;
    const data = req.data;
    if (!data || typeof data !== 'object') return true;
    for (const key of ['retCode', 'RetCode', 'ret', 'Ret', 'code']) {
        if (Object.prototype.hasOwnProperty.call(data, key) && Number(data[key]) !== 0) return false;
    }
    if (Object.prototype.hasOwnProperty.call(data, 'Code')) return [0, 10000].includes(Number(data.Code));
    return true;
}

function rainRestChance(data) {
    if (!data || typeof data !== 'object') return 0;
    let config = data.BaseConfig;
    if (typeof config === 'string') {
        try { config = JSON.parse(config); } catch (_) { return 0; }
    }
    const session = config && config.session;
    const segments = session && Array.isArray(session.timeSegment) ? session.timeSegment : [];
    const now = Math.floor(Date.now() / 1000);
    const active = segments.find(item => item && Number(item.status) === 2)
        || segments.find(item => {
            const range = item && item.timeRangeTs;
            return Array.isArray(range) && Number(range[0]) <= now && now <= Number(range[1]);
        });
    return active ? Math.max(0, Math.floor(Number(active.restChance) || 0)) : 0;
}

function rainFindValue(root, keys, depth) {
    if (!root || typeof root !== 'object' || (depth || 0) > 20) return undefined;
    for (const [key, value] of Object.entries(root)) {
        if (keys.includes(key)) return value;
        const found = rainFindValue(value, keys, (depth || 0) + 1);
        if (found !== undefined) return found;
    }
    return undefined;
}

// 领取失败每天最多进一次通知（手动运行照常报），防每个时段重复刷屏。
function rainFail(stats, msg, isCron) {
    qlog('红包雨', '领取失败：' + msg);
    const th = read(QTHROTTLE, {}) || {};
    if (!isCron || th.rainFailDay !== day) {
        stats.issues.push('红包雨：' + msg);
        try { write(QTHROTTLE, Object.assign({}, th, { rainFailDay: day })); } catch (_) {}
    } else qlog('跳过', '红包雨失败通知今日已发，本次静默');
}

async function redPacketRain(data, stats, isCron) {
    const slot = rainSlotFor(new Date(), isCron);
    if (!slot) return;
    const saved = read(QRAIN, null);
    const state = saved && saved.day === day && String(saved.uin) === String(data.uin)
        ? { day: day, uin: data.uin, slots: Array.isArray(saved.slots) ? saved.slots.map(String) : [] }
        : { day: day, uin: data.uin, slots: [] };
    if (slot !== 'manual' && state.slots.includes(slot)) { qlog('跳过', '红包雨 ' + slot + ' 点时段本日已跑'); return; }
    // 预算不够就不标记时段，留到同小时下一轮（每5分钟）再查，不丢时段也不硬挤。
    if (remaining() < 8000) { qlog('红包雨', '本轮预算不足，未标记时段，下轮再查'); stats.rainDeferred = true; return; }
    stats.rainChecked = true;
    const opts = { ct: 1, cv: 200605, mesh: 'DevopsCoinCenter3' };
    const rainReq = (method, param) => ({ module: 'music.actCenter.RedPacketRainSvr', method: method, param: param });
    let stateRes;
    try { stateRes = await appPost(data, 'Raining', rainReq('Raining', { RainKey: RAIN_KEY }), opts); }
    catch (e) { qlog('红包雨', '状态查询失败，未标记时段，下轮重试：' + errText(e)); return; }
    if (!rainSucceeded(stateRes)) { qlog('红包雨', '状态接口未成功，未标记时段，下轮重试'); return; }
    // 查成功才标记时段作废：查失败（网络/接口未成功）不标记，同小时下轮（5分钟）再查。
    if (slot !== 'manual') {
        state.slots.push(slot);
        if (write(QRAIN, state) === false) { rainFail(stats, '时段记录保存失败，本时段未领取', isCron); return; }
    }
    const rest = rainRestChance(stateRes.req_0 && stateRes.req_0.data);
    if (rest <= 0) { qlog('红包雨', '当前无可领次数，静默跳过'); return; }
    let completed = 0, coins = 0, failMsg = '';
    for (let i = 0; i < Math.min(rest, 6); i++) {
        if (remaining() < 6000) { qlog('红包雨', '预算不足，剩余次数本时段不再领取'); break; }
        try {
            const chanceRes = await appPost(data, 'IncrChance', rainReq('IncrChance', { RainKey: RAIN_KEY, IncrType: 2 }), opts);
            if (!rainSucceeded(chanceRes)) { failMsg = '增加次数未成功'; break; }
            await new Promise(resolve => setTimeout(resolve, 800));
            const drawRes = await appPost(data, 'DrawPrizes', rainReq('DrawPrizes', { RainKey: RAIN_KEY, HitNum: 10, HitStreakNum: 0 }), opts);
            if (!rainSucceeded(drawRes)) { failMsg = '抽奖未成功'; break; }
            completed++;
            const value = number(rainFindValue(drawRes.req_0 && drawRes.req_0.data, ['awardValue', 'RewardGold', 'rewardGold', 'coinNum', 'coin']));
            if (value > 0) coins += value;
        } catch (e) { failMsg = errText(e); break; }
    }
    if (completed) {
        stats.rain += completed;
        stats.rainCoins += coins;
        stats.coins += coins;
        // completed 只在 DrawPrizes 成功后才加，是成功次数不是尝试次数；
        // 金额字段没解析到时明说未提供，不写成 +0 冒充没得。
        stats.gifts.push('红包雨成功' + completed + '次' + (coins ? '+'+coins+'金币' : ''));
        qlog('红包雨', '成功领取 ' + completed + ' 次' + (coins ? '，+' + coins + ' 金币' : '，金额回执未提供，以余额为准'));
    }
    if (failMsg && !completed) rainFail(stats, failMsg, isCron);
    else if (failMsg) qlog('红包雨', '已领 ' + completed + ' 次，后续失败：' + failMsg);
}

function excludedTask(task) {
    const text = (task.Name || "") + " " + (task.TaskActTypID || "");
    return /红包雨|集卡|RedPacket/i.test(text);
}

function sources() {
    const list = [];
    function add(label, act, module, method, param, options) {
        list.push({label,act,request:{module,method,param},options});
    }
    const floorIds = [193,71,161,123,144,104,347,77];
    for (const id of floorIds) {
        add(id === 193 ? '日常任务' : id === 71 ? '视频进度' : '任务列表' + id, 'Z1NRf2o', 'music.activeCenter.FloorManagerSvr', 'GetFloors', {
            Release:1, PageID:'18NtBy', PersonalityMode:1, FloorIDs:[id]
        },{ct:1,cv:200305,mesh:'DevopsCoinCenter3'});
    }
    const modules = [['定时宝箱','Z1NRf2o','ZGp4ja'],['音响力','1nsAQf','Z1jtHy7']];
    modules.forEach(([label,act,id]) => add(label, act, 'music.activeCenter.ActTaskNewSvr', 'GetTaskModules', {actID:act,taskModuleIDs:[id]}));
    for (const method of ['EatMainPage','SleepMainPage']) add(method === 'EatMainPage' ? '吃饭页' : '睡觉页','GHs5y','music.actCenter.CoinsActiveSvr',method,{PageID:''});
    return list;
}

function taskKey(t) { return String(t._actID) + ':' + String(t.ID); }
function taskTitle(t) { return text(t.Name) || '未命名任务'; }
function video(t) {
    if ([1003,1004].includes(number(t.Type)) || /视频|看广告|翻倍广告/.test(t.Name || '')) return true;
    try {
        let ext = t.Ext && t.Ext.ActExt;
        if (typeof ext === 'string') ext = JSON.parse(ext);
        return !!(ext && ext.adPos && ext.adPos.ios);
    } catch (_) { return false; }
}
function tier(t) { return /^积分中心看视频广告得金币任务/.test(t.Name || ''); }
function classify(t) {
    if (excludedTask(t)) return 'excluded';
    const s = number(t.State);
    if (s === 2) return 'ready';
    if (s === 3 || (number(t.TaskMaxTimes) > 0 && number(t.TaskFinishTime) >= number(t.TaskMaxTimes))) return 'done';
    if (s !== 1) return 'inactive';
    if (tier(t)) return 'tier';
    if (video(t)) return 'video';
    if (number(t.Type) === 600) return 'timer';
    return 'pending';
}

function collect(root,source) {
    const map = new Map();
    let nodes = 0;
    function visit(v,act,depth) {
        if (depth > 30 || ++nodes > 80000) throw problem('任务数据过大，已跳过该组');
        if (typeof v === 'string') {
            if (!/^\s*[\[{]/.test(v)) return;
            try { v = JSON.parse(v); } catch (_) { return; }
        }
        if (!v || typeof v !== 'object') return;
        if (Array.isArray(v)) { for (const x of v) visit(x,act,depth+1); return; }
        const current = v.ActID || v.actID || act;
        if (v.ID && current && v.Type !== undefined && v.State !== undefined && Array.isArray(v.PrizeList)) {
            const task = Object.assign({}, v, {_actID:current,_src:source});
            const k = taskKey(task);
            if (!map.has(k) || number(task.State) === 3 || (number(task.State) === 2 && number(map.get(k).State) !== 3)) map.set(k,task);
        }
        for (const k of Object.keys(v)) if (typeof v[k] === 'object' || typeof v[k] === 'string') visit(v[k], current, depth+1);
    }
    visit(root,source.act,0);
    return map;
}

function problemAt(stats,stage,e) {
    if (e && (e.kind === 'stop' || e.kind === 'later' || e.kind === 'login')) throw e;
    const msg = stage + '：' + errText(e);
    stats.issues.push(msg);
    qlog('异常',msg);
}

async function scan(data,src,stats) {
    const r = await appPost(data,src.request.method,src.request,src.options);
    const value = decode(r,false);
    const group = collect(value,src);
    for (const [key,t] of stats.tasks) if (t._src === src && !group.has(key)) stats.tasks.delete(key);
    for (const [key,t] of group) stats.tasks.set(key,t);
    return group;
}

// 任务列表是只读查询，网络抖动自动重试一次（预算够才重试）；重试成功不报异常。
// 123 这类数字只是任务组编号（FloorID），不是接口返回码，单组偶发失败不等于领奖坏了。
async function scanRetry(data,src,stats) {
    try { return await scan(data,src,stats); }
    catch (e) {
        if (!e || e.kind !== 'network' || remaining() < 12000) throw e;
        qlog('重试', src.label + ' 网络异常，1.5 秒后重试一次');
        await new Promise(resolve => setTimeout(resolve, 1500));
        return scan(data,src,stats);
    }
}

// 单组失败先记连续次数：偶发只记日志下轮再查，不进异常通知；同一组连续3轮
// （约15分钟）都查不到才报异常，避免把一次网络抖动误报成故障。
function srcFailNote(stats,src,e) {
    const th = read(QTHROTTLE, {}) || {};
    const fails = Object.assign({}, th.srcFails || {});
    fails[src.label] = (Number(fails[src.label]) || 0) + 1;
    try { write(QTHROTTLE, Object.assign({}, th, { srcFails: fails })); } catch (_) {}
    if (fails[src.label] >= 3) {
        stats.issues.push(src.label + '：连续' + fails[src.label] + '轮未查到（' + errText(e) + '），该组任务暂未核对');
        qlog('异常', src.label + ' 连续失败 ' + fails[src.label] + ' 轮：' + errText(e));
    } else {
        stats.partial.push(src.label);
        qlog('跳过', src.label + ' 本轮未查到（' + errText(e) + '），下轮重试，不报异常');
    }
}
function srcOkNote(src) {
    const th = read(QTHROTTLE, {}) || {};
    if (th.srcFails && th.srcFails[src.label]) {
        const fails = Object.assign({}, th.srcFails);
        delete fails[src.label];
        try { write(QTHROTTLE, Object.assign({}, th, { srcFails: fails })); } catch (_) {}
    }
}

async function queryTasks(data,stats) {
    const list = sources();
    let failures = 0, okCount = 0;
    for (const src of list) {
        try { await scanRetry(data,src,stats); failures = 0; okCount++; srcOkNote(src); }
        catch (e) {
            if (e && (e.kind === 'stop' || e.kind === 'later')) throw e;
            srcFailNote(stats,src,e);
            if (e.kind === 'network' && ++failures >= 2 && !okCount) throw problem('网络连续异常，本轮停止','stop');
        }
    }
    if (!stats.tasks.size) throw problem('本轮未取得有效任务列表');
    const ordinary = list[0];
    const pending = Array.from(stats.tasks.values()).some(t => t._src === ordinary && classify(t) === 'pending');
    if (pending && remaining() > 12000) {
        qlog('复查','重新核对普通任务进度');
        try { await scanRetry(data,ordinary,stats); } catch (e) { if (!e || e.kind !== 'network') problemAt(stats,'复查日常进度',e); else qlog('跳过','复查日常进度网络异常，下轮再查'); }
    }
}

async function completeAllTasks(data,stats) {
    await queryTasks(data,stats);
    const priority = t => video(t) ? 2 : number(t.Type) === 600 ? 1 : 0;
    const queue = Array.from(stats.tasks.values()).filter(t => classify(t) === 'ready').sort((a,b) => priority(a)-priority(b));
    qlog('任务', '去重后 ' + stats.tasks.size + ' 项，可领取 ' + queue.length + ' 项');
    const touched = new Set(), unavailable = new Set();
    for (const initial of queue) {
        const key = taskKey(initial);
        const task = stats.tasks.get(key);
        if (!task || classify(task) !== 'ready' || stats.tried.has(key) || unavailable.has(task._src)) continue;
        const label = taskTitle(task);
        await pause('领奖：' + label);
        let latest;
        try { latest = (await scanRetry(data,task._src,stats)).get(key); }
        catch (e) {
            unavailable.add(task._src);
            problemAt(stats,'领奖前复查 ' + task._src.label,e);
            continue;
        }
        if (!latest || classify(latest) !== 'ready') {
            qlog('跳过',label + '：当前已非可领状态');
            continue;
        }
        if (remaining() < 3200) throw problem('时间不足，剩余可领项下轮继续','later');
        stats.tried.add(key);
        touched.add(latest._src);
        let reply;
        try {
            reply = await appPost(data,'AwardTaskPrize',{
                module:'music.activeCenter.ActTaskNewSvr',method:'AwardTaskPrize',
                param:{actID:latest._actID,TaskID:latest.ID}
            });
        } catch (e) {
            if (e.kind === 'stop' || e.kind === 'later') throw e;
            stats.unknown.add(key);
            qlog('待核实', label + '：' + errText(e) + '，本轮不重试');
            continue;
        }
        let result;
        try { result = decode(reply,true); }
        catch (e) { problemAt(stats,'领奖 ' + label,e); continue; }
        const status = result.taskStatusInfo || {};
        const amount = number(result.awardValue);
        const advanced = number(status.State) === 3 || (number(status.TaskFinishTime) !== null && number(latest.TaskFinishTime) !== null && number(status.TaskFinishTime) > number(latest.TaskFinishTime));
        if (!(amount > 0 || result.bAwardPrize === true || advanced)) {
            stats.unknown.add(key);
            qlog('待核实',label + '：回执未确认发奖，本轮不重试');
            continue;
        }
        stats.paid.add(key);
        if (amount > 0) stats.coins += amount;
        if (amount === null) stats.noAmount++;
        Object.assign(latest,status);
        qlog('领奖',label + (amount > 0 ? '：回执 +' + amount + ' 金币' : '：已确认领取，未计金币'));
    }
    for (const src of touched) {
        if (remaining() < 4500) break;
        try {
            const group = await scanRetry(data,src,stats);
            for (const [k,t] of group) {
                if (stats.unknown.has(k) && classify(t) === 'done') {
                    stats.unknown.delete(k); stats.reconciled++;
                    qlog('核对',taskTitle(t) + '：已是完成状态，无金额回执，不计入本轮金币');
                }
            }
        } catch (e) { problemAt(stats,'领奖后复查 ' + src.label,e); }
    }
}

async function coinBalance(data) {
    const result = decode(await appPost(data,'QueryWithdrawTierInfo',{
        module:'music.adsEarning.PointWithdrawSvr',method:'QueryWithdrawTierInfo',param:{placeholder:''}
    }), false);
    const balance = number(result.pointBalance);
    if (balance === null || balance < 0) throw problem('余额字段缺失');
    return balance;
}


// 签到时间参数（模块环境变量签到小时/分钟，默认 0:00 不限制）+ 小组件数据
function qqSignTime(){let h=0,m=0;try{const eh=parseInt(CTX&&CTX.env&&CTX.env['签到小时'],10),em=parseInt(CTX&&CTX.env&&CTX.env['签到分钟'],10);if(eh>=0&&eh<=23)h=eh;if(em>=0&&em<=59)m=em;}catch(e){}return{h,m};}
function qqSaveDaily(stats){
  try{const t=new Date();const z=n=>String(n).padStart(2,'0');
  const today=`${t.getFullYear()}-${z(t.getMonth()+1)}-${z(t.getDate())}`;const st=qqSignTime();
  let prev=null;try{prev=CTX.storage.getJSON('qqmusic_egern_daily_v1');}catch(e){}
  const sameDay=prev&&prev.date===today;
  const coins=(sameDay?Number(prev.coins||0):0)+Number(stats.coins||0);
  const gifts=[...(sameDay&&Array.isArray(prev.gifts)?prev.gifts:[]),...(stats.gifts||[])].slice(-6);
  // 余额必留：本轮查到用本轮，查不到保留上轮余额并标明，小组件不空白。
  const bal=(stats.balance!==null&&stats.balance!==undefined)?stats.balance:(prev&&prev.balance!==undefined?prev.balance:null);
  // 真实签到状态：本轮签到成功/已签，或今天早些轮次已确认签到，才算已签；
  // 只是今天跑过/写过记录（心跳、签到失败）不算，小组件不许假已签到。
  const signed=!!(stats.signedToday||(sameDay&&(prev.signed===true||/签到成功|今日已签到/.test(prev.status||'')))||(stats.daily||[]).some(x=>/签到成功|今日已签到/.test(x)));
  CTX.storage.setJSON('qqmusic_egern_daily_v1',{date:today,signed:signed,
    gain:'+'+coins+' 金币'+(gifts.length?' · '+gifts.join('、'):''),
    status:stats.daily&&stats.daily.length?stats.daily.join('；'):(signed?'今日已签到':'今日未签到'),
    extra:(bal!==null&&bal!==undefined?'余额 '+bal+((stats.balance===null||stats.balance===undefined)?'（上轮）':''):'余额未查到'),
    balance:bal,coins:coins,gifts:gifts,signTime:z(st.h)+':'+z(st.m),
    lastRunAt:`${z(t.getHours())}:${z(t.getMinutes())}`,
    updatedAt:`${today} ${z(t.getHours())}:${z(t.getMinutes())}`});}catch(e){}
}
// 每轮一启动就记上轮运行时间（只动 lastRunAt，不碰今日获得/余额），
// 静默轮次小组件也能看出脚本在每5分钟真跑，不是没跑。
function qqHeartbeat(){
  try{const t=new Date();const z=n=>String(n).padStart(2,'0');
  let prev=null;try{prev=CTX.storage.getJSON('qqmusic_egern_daily_v1');}catch(e){}
  const today=`${t.getFullYear()}-${z(t.getMonth()+1)}-${z(t.getDate())}`;
  const base=(prev&&typeof prev==='object')?prev:{date:today,signed:false,gain:'',status:'今日未签到',extra:'',coins:0,gifts:[]};
  if(base.date===today&&base.signed===undefined)base.signed=/签到成功|今日已签到/.test(base.status||'');
  base.lastRunAt=`${z(t.getHours())}:${z(t.getMinutes())}`;
  CTX.storage.setJSON('qqmusic_egern_daily_v1',base);}catch(e){}
}

function summarize(stats, isCron) {
    const counts = {ready:0,pending:0,inactive:0,done:0,video:0,timer:0,excluded:0,tier:0};
    const tiers = new Map();
    for (const [k,t] of stats.tasks) {
        const kind = stats.paid.has(k) ? 'done' : classify(t);
        if (tier(t)) {
            const group = tiers.get(t._actID) || {progress:null,total:null};
            const progress = number(t.Progress), target = number(t.TargetNum);
            if (Number.isSafeInteger(progress) && progress >= 0 && (group.progress === null || progress > group.progress)) group.progress = progress;
            if (Number.isSafeInteger(target) && target > 0 && (group.total === null || target > group.total)) group.total = target;
            tiers.set(t._actID,group);
            if (kind !== 'ready') continue;
        }
        if (kind === 'ready' && stats.tried.has(k)) continue;
        counts[kind]++;
    }
    const parts = ['任务领奖 ' + stats.paid.size + ' 次，回执 +' + stats.coins + ' 金币'];
    if (stats.noAmount) parts.push('其中 ' + stats.noAmount + ' 次未提供金额');
    // 余额行必显示：本轮没查到就显示上轮余额并标明，再没有也明说未查到。
    if (stats.balance !== null) parts.push('余额 ' + stats.balance);
    else if (stats.prevBalance !== null && stats.prevBalance !== undefined) parts.push('余额 ' + stats.prevBalance + '（上轮，本轮未查到）');
    else parts.push('余额 未查到');
    if (stats.tasks.size) {
        parts.push('待完成 ' + counts.pending + ' · 待计时 ' + counts.timer + ' · 其他视频 ' + counts.video);
        if (!tiers.size) parts.push('累计视频 进度未知');
        for (const g of tiers.values()) {
            if (g.progress === null) parts.push('累计视频 进度未知' + (g.total === null ? '' : '（共 ' + g.total + ' 档）'));
            else parts.push('累计视频 ' + g.progress + '/' + (g.total === null ? '未知' : g.total));
        }
        qlog('状态', '已完成/已领（不含累计视频）' + counts.done + ' · 未开放或状态未知 ' + counts.inactive + ' · 已排除 ' + counts.excluded);
    }
    if (counts.ready) parts.push('留待下轮复查 ' + counts.ready + ' 项');
    if (!stats.paid.size && !counts.ready && stats.tasks.size) parts.push('当前无可领任务：待完成需在App内做、视频需观看，余额未涨属正常');
    if (stats.partial && stats.partial.length) parts.push('部分任务组本轮未查到（' + stats.partial.join('、') + '），下轮自动重试');
    if (stats.reconciled) parts.push('另 ' + stats.reconciled + ' 项已完成，未计金额');
    if (stats.unknown.size) parts.push('发奖待核实 ' + stats.unknown.size + ' 项');
    if (stats.draws) parts.push('抽奖 ' + stats.draws + ' 次 ' + stats.gifts.slice(0,4).join('、'));
    if (stats.rain) parts.push('红包雨成功 ' + stats.rain + ' 次' + (stats.rainCoins ? '，+' + stats.rainCoins + ' 金币' : '，金额回执未提供，以余额为准'));
    else if (!isCron && stats.rainChecked) parts.push('红包雨：当前无可领次数');
    else if (!isCron && stats.rainDeferred) parts.push('红包雨：本轮预算不足，未查');
    parts.push(...stats.daily);
    if (stats.later) parts.push(stats.later);
    if (stats.issues.length) parts.push('异常 ' + stats.issues.length + ' 项：' + stats.issues.slice(0,3).join('；'));
    qlog('汇总',parts.join(' ｜ ')); qqSaveDaily(stats);
    // 金币到账/抽奖/签到结果/手动运行：照常弹。纯异常/待核实/留待下轮这类
    // 每5分钟会重复的，同签名30分钟只弹一次防刷屏（小组件上面已照记）。
    // +0 不弹：只有金币真到账（>0）才弹到账通知；签到成功但 +0、抽奖/红包雨
    // 无金额回执都只记小组件不弹。手动运行照常弹（下面 !isCron），异常走节流。
    const arrival = stats.coins > 0;
    const noisy = stats.issues.length || stats.unknown.size || stats.reconciled || stats.later;
    if (arrival || !isCron) {
        notify3('QQ音乐 · ' + VERSION, parts[0], parts.slice(1).join('\n'));
    } else if (noisy) {
        const sig = parts.join('|').replace(/\d+/g, '#');
        const th = read(QTHROTTLE, {}) || {};
        if (th.notifySig !== sig || Date.now() - (Number(th.notifyAt) || 0) >= NOTIFY_THROTTLE_MS) {
            notify3('QQ音乐 · ' + VERSION, parts[0], parts.slice(1).join('\n'));
            try { write(QTHROTTLE, Object.assign({}, th, { notifySig: sig, notifyAt: Date.now() })); } catch (_) {}
        } else qlog('跳过', '重复异常通知节流中（30分钟一次），本轮已真跑并记小组件');
    }
}

function today(value) {
    if (value === day) return true;
    const now = new Date();
    return now.getTimezoneOffset() === -480 && value === now.toDateString();
}

function updateThrottle(stats, data, prev) {
    try {
        // 只记状态不清通知节流字段；不设跳轮/退避，下一轮5分钟照常真跑。
        const cur = read(QTHROTTLE, {}) || {};
        write(QTHROTTLE, {
            day: day,
            lastRunAt: Date.now(),
            ckUpdatedAt: Number(data.updated_at) || 0,
            noCkNotifyAt: Number(cur.noCkNotifyAt || (prev && prev.noCkNotifyAt)) || 0,
            notifySig: cur.notifySig || '',
            notifyAt: Number(cur.notifyAt) || 0,
            rainFailDay: cur.rainFailDay || '',
            srcFails: cur.srcFails || {}
        });
    } catch (_) {}
}

async function execute(data, stats, isCron) {
        qlog('运行','v' + VERSION + ' · 只领取可领任务 · 间隔 2 秒');
        await pause('本轮启动');
        guard(data);
        // 先用已存 CK 签到，成功/已签不续期（老板定，降低风控）；凭证失效才续期重试一次
        // CK 刷新触发放宽：先用已存 CK 签到，成功/已签不续期（老板定，降风控）；
        // 签到接口只要不是网络/预算/锁类失败（泛化返回码、状态异常、鉴权类都算
        // 疑似凭证失效），就自动续期重试一次。每天最多续期一次防风控。
        const tryRefresh = async () => {
            if (stats.refreshed || today(data.last_refresh_day) || !data.refresh_key) return false;
            stats.refreshed = true;
            const renew = await refreshKey(data);
            if (!renew.ok) return false;
            storeDay(data,'last_refresh_day');
            return true;
        };
        const authLike = e => !(e && (e.kind === 'network' || e.kind === 'later' || e.kind === 'stop' || e.kind === 'login'));
        if (stats.first) {
            try {
                stats.daily.push(await dailySign(data));
                stats.signedToday = true;
                storeDay(data,'last_daily');
            } catch (e) {
                if (e && e.kind === 'login') throw e;
                if (!authLike(e)) problemAt(stats,'签到',e);
                else {
                    try {
                        if (!(await tryRefresh())) stats.daily.push('CK 已失效，自动续期也失败，请重开 QQ音乐进入金币签到页一次重新抓 CK');
                        else {
                            stats.daily.push(await dailySign(data));
                            stats.signedToday = true;
                            storeDay(data,'last_daily');
                        }
                    } catch (e2) { problemAt(stats,'续期重试',e2); }
                }
            }
        }
        // 红包雨时段有限，先于任务列表跑（签到/续期之后，CK 已确认可用）；
        // 非时段 cron 直接返回、零额外请求。任务列表被挤到下轮不丢，红包雨丢时段才可惜。
        try { await redPacketRain(data,stats,isCron); }
        catch (e) { problemAt(stats,'红包雨',e); }
        try { await completeAllTasks(data,stats); }
        catch (e) { problemAt(stats,'任务列表',e); }
        // 今天已签过、签到步被跳过时 CK 中途失效以前没人续期：任务步出现疑似
        // 凭证失效（非网络类异常）也触发续期，续上后补跑一次签到确认状态。
        if (!stats.refreshed && !today(data.last_refresh_day) && data.refresh_key
            && stats.issues.some(x=>/登录|失效|过期|401|403|auth|token|musickey|鉴权|凭证|接口返回|签到查询失败|签到状态异常/i.test(x))) {
            try {
                if (await tryRefresh()) {
                    qlog('续期','任务步疑似凭证失效，已自动续期');
                    stats.daily.push(await dailySign(data));
                    stats.signedToday = true;
                    storeDay(data,'last_daily');
                }
            } catch (e) { problemAt(stats,'续期后签到',e); }
        }
        if (!today(data.lottery_daily)) {
            try { await lottery(data,stats); }
            catch (e) { problemAt(stats,'抽奖',e); }
        }
}

async function run(isCron) {
    let data = read(QK, null);
    const throttle = read(QTHROTTLE, {}) || {};
    if (!data || !data.uin || !data.authst) {
        // 无 CK 时 cron 每5分钟弹一次纯属骚扰：6小时只提醒一次，手动运行照常提醒。
        if (!isCron || Date.now() - (Number(throttle.noCkNotifyAt) || 0) >= NO_CK_NOTIFY_MS) {
            notify3('QQ音乐 · ' + VERSION,'没有本机登录状态','装好模块开解密，重开 QQ音乐进入金币签到页一次');
            try { write(QTHROTTLE, Object.assign({}, throttle, { noCkNotifyAt: Date.now() })); } catch (_) {}
        } else qlog('跳过', '无登录状态，提醒已节流');
        return;
    }
    started = Date.now(); day = businessDay();
    // 老板亲定5分钟跑一次：cron不跳轮，旧版okAt/backoffUntil残留值一律忽略。
    const since = started - Number(prefsGet(LOCK) || 0);
    if (since >= 0 && since < LOCK_MS) { qlog('跳过','上一轮还在运行'); return; }
    lease = String(started);
    if (prefsSet(lease,LOCK) === false) throw problem('无法保存运行锁');
    qqHeartbeat();
    let prevBalance = null;
    try { const prevDaily = CTX.storage.getJSON('qqmusic_egern_daily_v1'); if (prevDaily && prevDaily.balance !== undefined) prevBalance = prevDaily.balance; } catch (_) {}
    const newStats = () => ({first:!today(data.last_daily),daily:[],tasks:new Map(),tried:new Set(),paid:new Set(),unknown:new Set(),coins:0,noAmount:0,draws:0,gifts:[],issues:[],reconciled:0,balance:null,prevBalance:prevBalance,later:'',rain:0,rainCoins:0,rainChecked:false,rainDeferred:false,partial:[],signedToday:today(data.last_daily),refreshed:false});
    let stats = newStats();
    try {
        try { await execute(data, stats, isCron); }
        catch (e) {
            if (!e || e.kind !== 'login') throw e;
            // 登录账号中途切换：不报异常，换新账号登录状态自动重跑一轮。
            // 已领项靠服务端状态防重复（可领才领、红包雨时段落盘），不会重复领。
            qlog('凭证', '登录账号已切换，自动重跑一轮');
            const fresh = read(QK, null);
            if (!fresh || !fresh.uin || !fresh.authst) throw problem('登录状态已被清除，留到下轮', 'stop');
            data = fresh; stats = newStats();
            await execute(data, stats, isCron);
        }
    } catch (e) {
        if (e.kind === 'later') stats.later = errText(e);
        else if (e.kind === 'login') { stats.later = '登录状态刚变化，下轮自动重跑'; qlog('跳过', stats.later); }
        else { stats.issues.push(errText(e)); qlog('停止',errText(e)); }
    } finally {
        // 余额必查：前面任何一步中止也不能跳过余额（旧版16:55就是这样丢的）。
        if (stats.balance === null && remaining() > 1800) {
            try { stats.balance = await coinBalance(data); }
            catch (e) { if (!e || e.kind !== 'login') qlog('异常', '余额：' + errText(e)); }
        }
        // 收尾永不抛错：汇总失败只记日志，锁必删，不再误弹「本轮中止」。
        try { updateThrottle(stats, data, throttle); } catch (_) {}
        try { summarize(stats, isCron); } catch (e) { qlog('异常', '汇总失败：' + errText(e)); }
        qlog('运行','任务结束');
        if (String(prefsGet(LOCK)) === lease) prefsRemove(LOCK);
    }
}

function hash33(text) {
    let hash = 5381;
    for (let i = 0; i < text.length; i++) hash = (hash + (hash << 5) + text.charCodeAt(i)) & 0x7fffffff;
    return hash;
}

function rotateLeft(value, bits) {
    return value << bits | value >>> (32 - bits);
}

function sha1Hex(text) {
    const input = unescape(encodeURIComponent(text));
    const words = [];
    for (let i = 0; i < input.length; i++) words[i >> 2] = (words[i >> 2] || 0) | input.charCodeAt(i) << (24 - i % 4 * 8);
    words[input.length >> 2] = (words[input.length >> 2] || 0) | 0x80 << (24 - input.length % 4 * 8);
    words[((input.length + 8 >> 6) + 1) * 16 - 1] = input.length * 8;
    let h0 = 0x67452301;
    let h1 = 0xefcdab89;
    let h2 = 0x98badcfe;
    let h3 = 0x10325476;
    let h4 = 0xc3d2e1f0;
    const w = new Array(80);
    for (let offset = 0; offset < words.length; offset += 16) {
        for (let i = 0; i < 80; i++) w[i] = i < 16 ? words[offset + i] || 0 : rotateLeft(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
        let a = h0, b = h1, c = h2, d = h3, e = h4;
        for (let i = 0; i < 80; i++) {
            let f, k;
            if (i < 20) {
                f = b & c | ~b & d;
                k = 0x5a827999;
            } else if (i < 40) {
                f = b ^ c ^ d;
                k = 0x6ed9eba1;
            } else if (i < 60) {
                f = b & c | b & d | c & d;
                k = 0x8f1bbcdc;
            } else {
                f = b ^ c ^ d;
                k = 0xca62c1d6;
            }
            const temp = (rotateLeft(a, 5) + f + e + k + w[i]) | 0;
            e = d;
            d = c;
            c = rotateLeft(b, 30);
            b = a;
            a = temp;
        }
        h0 = h0 + a | 0;
        h1 = h1 + b | 0;
        h2 = h2 + c | 0;
        h3 = h3 + d | 0;
        h4 = h4 + e | 0;
    }
    return [h0, h1, h2, h3, h4].map(x => (x >>> 0).toString(16).padStart(8, "0")).join("");
}

function bytesToBase64(bytes) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let output = "";
    for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i], b = i + 1 < bytes.length ? bytes[i + 1] : 0, c = i + 2 < bytes.length ? bytes[i + 2] : 0;
        const value = a << 16 | b << 8 | c;
        output += chars[value >>> 18 & 63] + chars[value >>> 12 & 63];
        output += i + 1 < bytes.length ? chars[value >>> 6 & 63] : "=";
        output += i + 2 < bytes.length ? chars[value & 63] : "=";
    }
    return output;
}

function zzcSign(payload) {
    const hash = sha1Hex(payload).toUpperCase();
    const one = [23, 14, 6, 36, 16, 7, 19].map(i => hash[i]).join("");
    const two = [16, 1, 32, 12, 19, 27, 8, 5].map(i => hash[i]).join("");
    const scramble = [89, 39, 179, 150, 218, 82, 58, 252, 177, 52, 186, 123, 120, 64, 242, 133, 143, 161, 121, 179];
    const bytes = scramble.map((value, i) => value ^ parseInt(hash.slice(i * 2, i * 2 + 2), 16));
    return ("zzc" + one + bytesToBase64(bytes).replace(/[\\/+=]/g, "") + two).toLowerCase();
}

export default async function (ctx) {
    CTX = ctx;
    if (ctx.request) {
        // 读体与抓 CK 各限 3 秒（模块 timeout 10 秒）：挂起就放行原请求，不拖 QQ音乐本身。
        let bodyText = '';
        try { bodyText = await withTimeout(ctx.request.text(), 3000, '抓CK读体超时'); }
        catch (e) { bodyText = ''; console.log('[QQMusic] 抓CK读体超时或失败，放行原请求'); }
        if (!bodyText) return undefined;
        let cookie = '';
        try { cookie = (ctx.request.headers && typeof ctx.request.headers.get === 'function') ? (ctx.request.headers.get('cookie') || '') : ((ctx.request.headers || {}).cookie || (ctx.request.headers || {}).Cookie || ''); } catch (e) {}
        REQ = { url: String(ctx.request.url || ''), headers: { cookie: cookie }, body: bodyText };
        try { await withTimeout(capture(), 3000, '抓CK超时'); } catch (e) { console.log('[QQMusic] 本机登录状态未更新'); }
        return { body: bodyText };
    }
    if (ctx.cron) { const st=qqSignTime(); const n=new Date();
      if (n.getHours()*60+n.getMinutes() < st.h*60+st.m) return undefined; }
    try { await run(!!ctx.cron); }
    catch (e) { qlog('异常', errText(e)); notify3('QQ音乐 · ' + VERSION, '本轮中止', errText(e)); }
    return undefined;
}
