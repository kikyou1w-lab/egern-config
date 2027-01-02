// 中国移动签到（Egern 版）
// 移植自 ZenmoFeiShi/Qx cmcc_sign.js v1.0.1（2026-12-23版），功能与加解密/签名逻辑照搬，
// 仅把圈X API 换成 Egern ctx：$request/$response->$request/$response垫片，$task.fetch->ctx.http，
// $prefs->ctx.storage，$notify->ctx.notify。CK通知只首次弹、重复静默（上游为2分钟节流）。
// 用法：装模块、开解密信任证书，打开中国移动App->我的->签到有礼进签到页抓CK；每天8:05自动签到领奖。
let CTX=null, $request, $response;
const $prefs={valueForKey:k=>{try{return CTX.storage.get(k)}catch(e){return null}},setValueForKey:(v,k)=>{try{CTX.storage.set(k,v)}catch(e){}}};
function $notify(t,s,b){try{CTX.notify({title:t+(s?" "+s:""),body:b||"",sound:true,duration:8})}catch(e){}}
// 收尾时限（2026-12-31 修超时）：单次请求（含读 body）最多 15 秒，整轮任务最多 100 秒，
// 都先于模块 timeout（150 秒）收尾；ctx.http 的 timeout 选项不保证被平台兑现，必须自己 race。
const CMCC_REQ_TIMEOUT_MS=15000, CMCC_TASK_DEADLINE_MS=240000, CMCC_CAPTURE_TIMEOUT_MS=6000, CMCC_LOCK_STALE_MS=320000;
let CMCC_DEADLINE_AT=0;
function cmccRemainingMs(){return CMCC_DEADLINE_AT?CMCC_DEADLINE_AT-Date.now():Infinity;}
function cmccRace(promise,ms,label){
  let timer=null;
  const timeout=new Promise((_,rej)=>{timer=setTimeout(()=>rej(new Error(label+"超时（"+Math.max(1,Math.round(ms/1000))+"秒），提前收尾")),ms);});
  return Promise.race([Promise.resolve(promise),timeout]).then(
    v=>{if(timer)clearTimeout(timer);return v;},
    e=>{if(timer)clearTimeout(timer);throw e;});
}
const $task={fetch:async o=>{
  const budget=Math.min(CMCC_REQ_TIMEOUT_MS,cmccRemainingMs());
  if(!(budget>1000))throw new Error("任务总时限已到，提前收尾");
  const started=Date.now();
  const opt={headers:o.headers||{},timeout:budget,redirect:"follow"};
  let resp;
  if((o.method||"GET").toUpperCase()==="POST"){opt.body=o.body||"";resp=await cmccRace(CTX.http.post(o.url,opt),budget,"请求");}
  else resp=await cmccRace(CTX.http.get(o.url,opt),budget,"请求");
  const headers={};
  try{if(resp.headers&&resp.headers.forEach)resp.headers.forEach((v,k)=>{headers[k]=headers[k]?headers[k]+", "+v:v;});}catch(e){}
  try{if(resp.headers&&resp.headers.get){const sc=resp.headers.get("set-cookie");if(sc)headers["set-cookie"]=sc;}}catch(e){}
  const left=budget-(Date.now()-started);
  if(!(left>0))throw new Error("读响应超时，提前收尾");
  let body="";try{body=await cmccRace(resp.text(),left,"读响应");}catch(e){if(/超时/.test(String(e&&e.message||e)))throw e;}
  return {statusCode:resp.status||200,headers:headers,body:body};
}};
function $done(){}
function cmHex(s) {
  var o = new Uint8Array(s.length / 2);
  for (var i = 0; i < o.length; i++) o[i] = parseInt(s.substr(i * 2, 2), 16);
  return o;
}

var CM_AES = (function () {
  var S = new Uint8Array(256), I = new Uint8Array(256), d = new Uint8Array(256);
  var i, x = 0, xi = 0;
  for (i = 0; i < 256; i++) d[i] = i < 128 ? i << 1 : (i << 1) ^ 0x11b;
  for (i = 0; i < 256; i++) {
    var s = xi ^ (xi << 1) ^ (xi << 2) ^ (xi << 3) ^ (xi << 4);
    s = (s >>> 8) ^ (s & 255) ^ 0x63;
    S[x] = s;
    I[s] = x;
    var x2 = d[x], x4 = d[x2], x8 = d[x4];
    if (!x) { x = xi = 1; } else { x = x2 ^ d[d[d[x8 ^ x2]]]; xi ^= d[d[xi]]; }
  }
  var T = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  var U = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)];
  for (i = 0; i < 256; i++) {
    var a = S[i], a2 = d[a], a3 = a2 ^ a;
    var t = ((a2 << 24) | (a << 16) | (a << 8) | a3) >>> 0;
    T[0][i] = t; T[1][i] = ((t >>> 8) | (t << 24)) >>> 0; T[2][i] = ((t >>> 16) | (t << 16)) >>> 0; T[3][i] = ((t >>> 24) | (t << 8)) >>> 0;
    var b = I[i], b2 = d[b], b4 = d[b2], b8 = d[b4];
    var m9 = b8 ^ b, mb = b8 ^ b2 ^ b, md = b8 ^ b4 ^ b, me = b8 ^ b4 ^ b2;
    var u = ((me << 24) | (m9 << 16) | (md << 8) | mb) >>> 0;
    U[0][i] = u; U[1][i] = ((u >>> 8) | (u << 24)) >>> 0; U[2][i] = ((u >>> 16) | (u << 16)) >>> 0; U[3][i] = ((u >>> 24) | (u << 8)) >>> 0;
  }
  function expand(k) {
    var w = new Uint32Array(44), r = 1;
    for (var n = 0; n < 4; n++) w[n] = ((k[n * 4] << 24) | (k[n * 4 + 1] << 16) | (k[n * 4 + 2] << 8) | k[n * 4 + 3]) >>> 0;
    for (n = 4; n < 44; n++) {
      var v = w[n - 1];
      if (n % 4 === 0) {
        v = ((S[(v >>> 16) & 255] << 24) | (S[(v >>> 8) & 255] << 16) | (S[v & 255] << 8) | S[v >>> 24]) ^ (r << 24);
        r = d[r] & 255;
      }
      w[n] = (w[n - 4] ^ v) >>> 0;
    }
    return w;
  }
  function invExpand(w) {
    var o = new Uint32Array(44);
    for (var r = 0; r <= 10; r++) {
      for (var c = 0; c < 4; c++) {
        var v = w[(10 - r) * 4 + c];
        o[r * 4 + c] = (r === 0 || r === 10) ? v : (U[0][S[v >>> 24]] ^ U[1][S[(v >>> 16) & 255]] ^ U[2][S[(v >>> 8) & 255]] ^ U[3][S[v & 255]]) >>> 0;
      }
    }
    return o;
  }
  function be(b, p) { return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; }
  function put(b, p, v) { b[p] = v >>> 24; b[p + 1] = (v >>> 16) & 255; b[p + 2] = (v >>> 8) & 255; b[p + 3] = v & 255; }
  function encrypt(pt, key, iv) {
    var w = expand(key), pad = 16 - (pt.length % 16), n = pt.length + pad, out = new Uint8Array(n);
    out.set(pt);
    for (var i = pt.length; i < n; i++) out[i] = pad;
    var c0 = be(iv, 0), c1 = be(iv, 4), c2 = be(iv, 8), c3 = be(iv, 12);
    var T0 = T[0], T1 = T[1], T2 = T[2], T3 = T[3];
    for (var p = 0; p < n; p += 16) {
      var a = (be(out, p) ^ c0 ^ w[0]) >>> 0, b = (be(out, p + 4) ^ c1 ^ w[1]) >>> 0, c = (be(out, p + 8) ^ c2 ^ w[2]) >>> 0, e = (be(out, p + 12) ^ c3 ^ w[3]) >>> 0;
      var k = 4;
      for (var r = 1; r < 10; r++) {
        var a1 = T0[a >>> 24] ^ T1[(b >>> 16) & 255] ^ T2[(c >>> 8) & 255] ^ T3[e & 255] ^ w[k++];
        var b1 = T0[b >>> 24] ^ T1[(c >>> 16) & 255] ^ T2[(e >>> 8) & 255] ^ T3[a & 255] ^ w[k++];
        var c1x = T0[c >>> 24] ^ T1[(e >>> 16) & 255] ^ T2[(a >>> 8) & 255] ^ T3[b & 255] ^ w[k++];
        var e1 = T0[e >>> 24] ^ T1[(a >>> 16) & 255] ^ T2[(b >>> 8) & 255] ^ T3[c & 255] ^ w[k++];
        a = a1 >>> 0; b = b1 >>> 0; c = c1x >>> 0; e = e1 >>> 0;
      }
      c0 = (((S[a >>> 24] << 24) | (S[(b >>> 16) & 255] << 16) | (S[(c >>> 8) & 255] << 8) | S[e & 255]) ^ w[k++]) >>> 0;
      c1 = (((S[b >>> 24] << 24) | (S[(c >>> 16) & 255] << 16) | (S[(e >>> 8) & 255] << 8) | S[a & 255]) ^ w[k++]) >>> 0;
      c2 = (((S[c >>> 24] << 24) | (S[(e >>> 16) & 255] << 16) | (S[(a >>> 8) & 255] << 8) | S[b & 255]) ^ w[k++]) >>> 0;
      c3 = (((S[e >>> 24] << 24) | (S[(a >>> 16) & 255] << 16) | (S[(b >>> 8) & 255] << 8) | S[c & 255]) ^ w[k++]) >>> 0;
      put(out, p, c0); put(out, p + 4, c1); put(out, p + 8, c2); put(out, p + 12, c3);
    }
    return out;
  }
  function decrypt(ct, key, iv) {
    if (!ct.length || ct.length % 16) return null;
    var w = invExpand(expand(key)), out = new Uint8Array(ct.length);
    var c0 = be(iv, 0), c1 = be(iv, 4), c2 = be(iv, 8), c3 = be(iv, 12);
    var U0 = U[0], U1 = U[1], U2 = U[2], U3 = U[3];
    for (var p = 0; p < ct.length; p += 16) {
      var n0 = be(ct, p), n1 = be(ct, p + 4), n2 = be(ct, p + 8), n3 = be(ct, p + 12);
      var a = (n0 ^ w[0]) >>> 0, b = (n1 ^ w[1]) >>> 0, c = (n2 ^ w[2]) >>> 0, e = (n3 ^ w[3]) >>> 0;
      var k = 4;
      for (var r = 1; r < 10; r++) {
        var a1 = U0[a >>> 24] ^ U1[(e >>> 16) & 255] ^ U2[(c >>> 8) & 255] ^ U3[b & 255] ^ w[k++];
        var b1 = U0[b >>> 24] ^ U1[(a >>> 16) & 255] ^ U2[(e >>> 8) & 255] ^ U3[c & 255] ^ w[k++];
        var c1x = U0[c >>> 24] ^ U1[(b >>> 16) & 255] ^ U2[(a >>> 8) & 255] ^ U3[e & 255] ^ w[k++];
        var e1 = U0[e >>> 24] ^ U1[(c >>> 16) & 255] ^ U2[(b >>> 8) & 255] ^ U3[a & 255] ^ w[k++];
        a = a1 >>> 0; b = b1 >>> 0; c = c1x >>> 0; e = e1 >>> 0;
      }
      var o0 = ((I[a >>> 24] << 24) | (I[(e >>> 16) & 255] << 16) | (I[(c >>> 8) & 255] << 8) | I[b & 255]) ^ w[k++];
      var o1 = ((I[b >>> 24] << 24) | (I[(a >>> 16) & 255] << 16) | (I[(e >>> 8) & 255] << 8) | I[c & 255]) ^ w[k++];
      var o2 = ((I[c >>> 24] << 24) | (I[(b >>> 16) & 255] << 16) | (I[(a >>> 8) & 255] << 8) | I[e & 255]) ^ w[k++];
      var o3 = ((I[e >>> 24] << 24) | (I[(c >>> 16) & 255] << 16) | (I[(b >>> 8) & 255] << 8) | I[a & 255]) ^ w[k++];
      put(out, p, (o0 ^ c0) >>> 0); put(out, p + 4, (o1 ^ c1) >>> 0); put(out, p + 8, (o2 ^ c2) >>> 0); put(out, p + 12, (o3 ^ c3) >>> 0);
      c0 = n0; c1 = n1; c2 = n2; c3 = n3;
    }
    var pad = out[out.length - 1];
    if (pad < 1 || pad > 16) return null;
    for (var q = out.length - pad; q < out.length; q++) if (out[q] !== pad) return null;
    return out.subarray(0, out.length - pad);
  }
  return { encrypt: encrypt, decrypt: decrypt };
})();

var CM_B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function cmB64Dec(s) {
  s = s.replace(/\s+/g, "");
  if (!s.length || s.length % 4 || !/^[A-Za-z0-9+\/]+={0,2}$/.test(s)) return null;
  var map = cmB64Dec.m;
  if (!map) { map = cmB64Dec.m = new Uint8Array(256); for (var i = 0; i < 64; i++) map[CM_B64.charCodeAt(i)] = i; }
  var pad = s.charAt(s.length - 1) === "=" ? (s.charAt(s.length - 2) === "=" ? 2 : 1) : 0;
  var n = s.length / 4 * 3 - pad, o = new Uint8Array(n), p = 0;
  for (var j = 0; j < s.length; j += 4) {
    var v = (map[s.charCodeAt(j)] << 18) | (map[s.charCodeAt(j + 1)] << 12) | (map[s.charCodeAt(j + 2)] << 6) | map[s.charCodeAt(j + 3)];
    if (p < n) o[p++] = v >>> 16;
    if (p < n) o[p++] = (v >>> 8) & 255;
    if (p < n) o[p++] = v & 255;
  }
  return o;
}
function cmB64Enc(b) {
  var parts = [], cur = [], n = b.length;
  for (var i = 0; i < n; i += 3) {
    var a = b[i], c = i + 1 < n ? b[i + 1] : 0, e = i + 2 < n ? b[i + 2] : 0;
    cur.push(CM_B64.charAt(a >>> 2), CM_B64.charAt(((a & 3) << 4) | (c >>> 4)), i + 1 < n ? CM_B64.charAt(((c & 15) << 2) | (e >>> 6)) : "=", i + 2 < n ? CM_B64.charAt(e & 63) : "=");
    if (cur.length >= 8192) { parts.push(cur.join("")); cur = []; }
  }
  parts.push(cur.join(""));
  return parts.join("");
}
function cmUtf8Dec(b) {
  var parts = [], cur = [], i = 0, n = b.length;
  while (i < n) {
    var c = b[i++], u;
    if (c < 0x80) u = c;
    else if (c < 0xe0) u = ((c & 31) << 6) | (b[i++] & 63);
    else if (c < 0xf0) u = ((c & 15) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    else u = ((c & 7) << 18) | ((b[i++] & 63) << 12) | ((b[i++] & 63) << 6) | (b[i++] & 63);
    if (u > 0xffff) { u -= 0x10000; cur.push(0xd800 + (u >> 10), 0xdc00 + (u & 1023)); } else cur.push(u);
    if (cur.length >= 4096) { parts.push(String.fromCharCode.apply(null, cur)); cur = []; }
  }
  parts.push(String.fromCharCode.apply(null, cur));
  return parts.join("");
}
function cmUtf8Enc(s) {
  var n = s.length, o = new Uint8Array(n * 3), p = 0;
  for (var i = 0; i < n; i++) {
    var c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < n) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); }
    if (c < 0x80) o[p++] = c;
    else if (c < 0x800) { o[p++] = 0xc0 | (c >> 6); o[p++] = 0x80 | (c & 63); }
    else if (c < 0x10000) { o[p++] = 0xe0 | (c >> 12); o[p++] = 0x80 | ((c >> 6) & 63); o[p++] = 0x80 | (c & 63); }
    else { o[p++] = 0xf0 | (c >> 18); o[p++] = 0x80 | ((c >> 12) & 63); o[p++] = 0x80 | ((c >> 6) & 63); o[p++] = 0x80 | (c & 63); }
  }
  return o.subarray(0, p);
}
function cmMd5(str) {
  var b = cmUtf8Enc(str), n = b.length, words = ((n + 8) >>> 6) + 1, X = new Int32Array(words * 16), i;
  for (i = 0; i < n; i++) X[i >> 2] |= b[i] << ((i % 4) * 8);
  X[n >> 2] |= 0x80 << ((n % 4) * 8);
  X[words * 16 - 2] = n * 8;
  var K = cmMd5.K;
  if (!K) { K = cmMd5.K = new Int32Array(64); for (i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0; }
  var R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  var A = 0x67452301, B = 0xefcdab89 | 0, C = 0x98badcfe | 0, D = 0x10325476;
  for (var o = 0; o < X.length; o += 16) {
    var a = A, c1 = B, c = C, d = D;
    for (i = 0; i < 64; i++) {
      var f, g, q = i >> 4;
      if (q === 0) { f = (c1 & c) | (~c1 & d); g = i; }
      else if (q === 1) { f = (d & c1) | (~d & c); g = (5 * i + 1) % 16; }
      else if (q === 2) { f = c1 ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (c1 | ~d); g = (7 * i) % 16; }
      var s = R[q * 4 + (i % 4)], t = (a + f + K[i] + X[o + g]) | 0, tmp = d;
      d = c; c = c1; c1 = (c1 + ((t << s) | (t >>> (32 - s)))) | 0; a = tmp;
    }
    A = (A + a) | 0; B = (B + c1) | 0; C = (C + c) | 0; D = (D + d) | 0;
  }
  var out = "", arr = [A, B, C, D];
  for (i = 0; i < 4; i++) for (var j = 0; j < 4; j++) { var v = (arr[i] >>> (j * 8)) & 255; out += (v < 16 ? "0" : "") + v.toString(16); }
  return out;
}

const CMCC_STORE = "cmcc_sign_qx_v1";
const CMCC_BASE = "https://wx.10086.cn";
const CMCC_ACTIVITY = "1021122301";
const CMCC_CHANNEL = "P00000132551";
const CMCC_HUB = "qwhdhub";
const CMCC_H5_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148/wkwebview leadeon/12.5.9/CMCCIT";
const CMCC_APP_UA = "ChinaMobile/12.5.9 (iPhone; iOS 27.0.1; Scale/3.00)";
const CMCC_REQ_KEY = "tVkdaRWRY0ZkV1Vr";
const CMCC_REQ_IV = "VjFSQ1ZtVkQxRTlQ";
const CMCC_RESP_KEY = "RYV0hCV1lV25KYVJ";
const CMCC_TOK_KEY = "bAIgvwAuA4tbDr9d";
const CMCC_TOK_IV = "9791027341711819";
const CMCC_SALT = "Leadeon/SecurityOrganization";

function cmccError(err) {
    return (err && (err.message || err.error)) || String(err || "未知错误");
}

function cmccLog(text) {
    console.log("[中国移动签到] " + text);
}

function cmccMaskPhone(p) {
    var s = String(p || "").replace(/\D/g, "");
    if (s.length === 11) return s.slice(0, 3) + "****" + s.slice(7);
    return s || "";
}

function cmccStatePhone(st) {
    if (!st) return "";
    if (st.base && st.base.userCheckId) {
        var n = parseInt(String(st.base.userCheckId), 16);
        if (n && String(n).length === 11) return String(n);
    }
    if (st.phone) return String(st.phone);
    return "";
}

let CMCC_IS_CRON=false;
function cmccNotifyFail(subtitle, body) {
    if (CMCC_IS_CRON) {
        var d=new Date(); var z=function(x){return String(x).padStart(2,'0');};
        var key='cmcc_notify_fail_'+subtitle+'_'+d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate());
        try{ if(CTX.storage.get(key)) return; CTX.storage.set(key,'1'); }catch(e){}
    }
    cmccNotify(subtitle, body);
}
function cmccNotify(subtitle, body) {
    var st = cmccLoad();
    var ph = cmccMaskPhone(cmccStatePhone(st));
    var sub = (ph ? ph + " · " : "") + (subtitle || "");
    try { $notify("中国移动签到", sub, body || ""); } catch (e) {}
}

function cmccCaptureNotify(detail) {
    var st = cmccLoad();
    if (st.ckNotified) return; // CK通知只首次弹，重复静默
    st.ckNotified = true;
    st.ckNotifyAt = Date.now();
    cmccSave(st);
    cmccNotify("CK 已获取", detail || "之后会自动签到，也可先手动运行任务「中国移动签到」");
}

function cmccSleep(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function cmccPad(n) {
    return n < 10 ? "0" + n : String(n);
}

function cmccToday() {
    var d = new Date(Date.now() + 8 * 3600 * 1000);
    return String(d.getUTCFullYear()) + cmccPad(d.getUTCMonth() + 1) + cmccPad(d.getUTCDate());
}

function cmccBytes(s) {
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 255;
    return out;
}

function cmccAesEncStr(text, keyStr, ivStr) {
    return cmB64Enc(CM_AES.encrypt(cmUtf8Enc(text), cmccBytes(keyStr), cmccBytes(ivStr)));
}

function cmccAesDecStr(body, keyStr, ivStr) {
    if (typeof body !== "string") return null;
    var ct = cmB64Dec(body);
    if (!ct || !ct.length) return null;
    var pt = CM_AES.decrypt(ct, cmccBytes(keyStr), cmccBytes(ivStr));
    if (!pt) return null;
    return cmUtf8Dec(pt);
}

function cmccUuid() {
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
        var r = Math.floor(Math.random() * 16);
        var v = c === "x" ? r : ((r & 3) | 8);
        return v.toString(16);
    });
}

function cmccHeader(headers, name) {
    var keys = Object.keys(headers || {});
    for (var i = 0; i < keys.length; i++) {
        if (keys[i].toLowerCase() === name.toLowerCase()) {
            var v = headers[keys[i]];
            return v == null ? "" : String(v);
        }
    }
    return "";
}

function cmccCookieList(raw) {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(function (x) { return String(x || ""); });
    return String(raw).split(/,(?=\s*[A-Za-z][A-Za-z0-9_\-]*=)/);
}

function cmccCookieMap(raw) {
    var list = cmccCookieList(raw), map = {};
    for (var i = 0; i < list.length; i++) {
        var seg = String(list[i] || "").trim().split(";")[0];
        var eq = seg.indexOf("=");
        if (eq < 1) continue;
        var k = seg.slice(0, eq).trim();
        var v = seg.slice(eq + 1).trim();
        if (k) map[k] = v;
    }
    return map;
}

function cmccAppTokenFromHeaders(headers) {
    var list = cmccCookieList(cmccHeader(headers, "set-cookie"));
    for (var i = 0; i < list.length; i++) {
        var sc = String(list[i] || "").trim();
        if (/(?:^|;\s*)JSESSIONID=/.test(sc)) return sc;
    }
    return "";
}

function cmccLoad() {
    try { return JSON.parse($prefs.valueForKey(CMCC_STORE) || "{}") || {}; } catch (e) { return {}; }
}

function cmccSave(state) {
    try { $prefs.setValueForKey(JSON.stringify(state), CMCC_STORE); } catch (e) {}
}

function cmccUpdate(patch) {
    var st = cmccLoad();
    var keys = Object.keys(patch || {});
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (k === "base" && patch.base && st.base) st.base = Object.assign({}, st.base, patch.base);
        else st[k] = patch[k];
    }
    cmccSave(st);
    return st;
}

function cmccPickParams(text, out) {
    if (!text) return;
    var s = String(text);
    var m = /\/qwhdmark\/(\d+)/.exec(s);
    if (m && m[1]) out.activityId = m[1];
    var c = /[?&]channelId=([A-Za-z0-9]+)/.exec(s);
    if (c && c[1]) out.channelId = c[1];
}

function cmccLearnParams(url, referer) {
    var patch = {};
    function add(s) {
        if (!s) return;
        var str = String(s);
        cmccPickParams(str, patch);
        try {
            var dec = decodeURIComponent(str);
            if (dec !== str) cmccPickParams(dec, patch);
            var m = /[?&]actUrl=([^&#]+)/.exec(dec);
            if (m) {
                var au = decodeURIComponent(m[1]);
                cmccPickParams(au, patch);
                try { cmccPickParams(decodeURIComponent(au), patch); } catch (e) {}
            }
        } catch (e) {}
    }
    add(url);
    add(referer);
    if (Object.keys(patch).length) cmccUpdate(patch);
}

function cmccOnRequestHeader() {
    var url = ($request && $request.url) || "";
    var headers = ($request && $request.headers) || {};
    if (/\/qwhdhub\/api\/mark\//.test(url)) {
        var ck = cmccHeader(headers, "cookie");
        var m = /(?:^|;\s*)QWHD_SESSION_TOKEN=([^;]+)/.exec(ck);
        if (m) {
            var patch = { h5Token: m[1], h5At: Date.now(), h5Cookie: ck };
            var ref = cmccHeader(headers, "referer");
            if (/\/qwhdmark\//.test(ref)) patch.referer = ref;
            cmccUpdate(patch);
            cmccCaptureNotify("活动 CK 已获取");
        }
        cmccLearnParams(url, cmccHeader(headers, "referer"));
    }
}

function cmccOnRequestBody() {
    var url = ($request && $request.url) || "";
    var body = ($request && $request.body) || "";
    var headers = ($request && $request.headers) || {};
    if (/\/qwhdsso\/appTokenLogin/i.test(url)) {
        var obj = null;
        try { obj = JSON.parse(body); } catch (e) {}
        if (!obj) return;
        var patch = {};
        if (obj.token && /JSESSIONID=/.test(String(obj.token))) {
            patch.appToken = String(obj.token);
            patch.appTokenAt = Date.now();
            var um = /(?:^|;\s*)UID=([^;]+)/.exec(String(obj.token));
            if (um) patch.uid = um[1];
            var tm = /(?:^|;\s*)ticketID=([^;]+)/.exec(String(obj.token));
            if (tm) patch.ticketId = tm[1];
        }
        if (obj.jwtToken) patch.jwt = String(obj.jwtToken);
        var base = {};
        ["provinceCode", "cityCode", "userCheckId", "carrierOperator", "appVersionCode"].forEach(function (k) {
            if (obj[k]) base[k] = String(obj[k]);
        });
        if (Object.keys(base).length) patch.base = base;
        var ua = cmccHeader(headers, "user-agent");
        if (ua) patch.h5Ua = ua;
        cmccUpdate(patch);
        cmccLearnParams(url, cmccHeader(headers, "referer"));
        if (patch.appToken || patch.base) cmccCaptureNotify("App CK 已保存，之后可自动签到");
        return;
    }
    if (/\/biz-orange\/LN\/.+\/autoLogin/i.test(url)) {
        var plain = cmccAesDecStr(body, CMCC_REQ_KEY, CMCC_REQ_IV);
        if (!plain) return;
        var tpl = null;
        try { tpl = JSON.parse(plain); } catch (e) {}
        if (!tpl || !tpl.xk) return;
        var p = { tpl: plain, xk: String(tpl.xk), tplUrl: url, tplAt: Date.now() };
        var ua2 = cmccHeader(headers, "user-agent");
        if (ua2) p.tplUa = ua2;
        if (tpl.tel) p.phone = String(tpl.tel);
        var hadTpl = !!cmccLoad().tpl;
        cmccUpdate(p);
        if (!hadTpl) cmccCaptureNotify("自动登录模板已保存，可自动刷新 CK");
    }
}

function cmccOnResponse() {
    var headers = ($response && $response.headers) || {};
    var body = ($response && $response.body) || "";
    var map = cmccCookieMap(cmccHeader(headers, "set-cookie"));
    if (map.QWHD_SESSION_TOKEN) {
        var parts = [];
        if (map.qwhd_center_router) parts.push("qwhd_center_router=" + map.qwhd_center_router);
        if (map.yx) parts.push("yx=" + map.yx);
        parts.push("QWHD_SESSION_TOKEN=" + map.QWHD_SESSION_TOKEN);
        var patch = { h5Token: map.QWHD_SESSION_TOKEN, h5At: Date.now(), h5Cookie: parts.join("; ") };
        var reqUrl = (typeof $request !== "undefined" && $request && $request.url) || "";
        if (/\/qwhdmark\//.test(reqUrl)) patch.referer = reqUrl;
        cmccUpdate(patch);
        cmccCaptureNotify("活动 CK 已获取");
    }
    if (typeof body !== "string" || !body.length) return;
    var obj = null;
    try { obj = JSON.parse(body); } catch (e) {}
    if (obj) {
        if (obj.code === "SUCCESS" && obj.data && obj.data.jwt) {
            cmccUpdate({ jwt: String(obj.data.jwt), jwtAt: Date.now() });
            cmccCaptureNotify("登录凭证已更新");
            if (obj.data.url) {
                try { cmccLearnParams("", decodeURIComponent(obj.data.url)); } catch (e) { cmccLearnParams("", obj.data.url); }
            }
        }
        return;
    }
    if (body.length > 200000 || !/^[A-Za-z0-9+/=\s]+$/.test(body)) return;
    var dec = cmccAesDecStr(body, CMCC_RESP_KEY, CMCC_REQ_IV);
    if (!dec) return;
    var d = null;
    try { d = JSON.parse(dec); } catch (e) {}
    if (d && String(d.retCode) === "000000") {
        var at = cmccAppTokenFromHeaders(headers);
        if (at) {
            var okPatch = { appToken: at, appTokenAt: Date.now() };
            if (d.rspBody && /^1\d{10}$/.test(String(d.rspBody.userName || ""))) okPatch.phone = String(d.rspBody.userName);
            cmccUpdate(okPatch);
            cmccCaptureNotify("App CK 已获取");
        }
    }
}

function cmccEnsureBase(st) {
    var tpl = null;
    try { tpl = JSON.parse(st.tpl || "{}"); } catch (e) { tpl = null; }
    var b = st.base || {};
    if (!b.provinceCode && tpl && tpl.prov) b.provinceCode = String(tpl.prov);
    if (!b.cityCode && tpl && tpl.city) b.cityCode = String(tpl.city);
    if (!b.userCheckId) {
        var ph = st.phone || (tpl && tpl.tel) || "";
        if (/^1\d{10}$/.test(String(ph))) b.userCheckId = parseInt(String(ph), 10).toString(16);
    }
    if (!b.appVersionCode && tpl && tpl.cv) b.appVersionCode = String(tpl.cv);
    if (!b.carrierOperator) b.carrierOperator = "002";
    if (!b.provinceCode) b.provinceCode = "571";
    if (!b.cityCode) b.cityCode = "0579";
    if (!b.appVersionCode) b.appVersionCode = "12.5.9";
    st.base = b;
    return b;
}

function cmccMintAllowed(st) {
    var tpl = null;
    try { tpl = JSON.parse(st.tpl || "{}"); } catch (e) { tpl = null; }
    if (!tpl || !st.xk) return false;
    if (st.base && st.base.userCheckId && tpl.tel) {
        var dec = String(parseInt(String(st.base.userCheckId), 16));
        if (dec !== String(tpl.tel)) return false;
    }
    return true;
}

async function cmccGetLoginPage(st) {
    var activityId = st.activityId || CMCC_ACTIVITY;
    var channelId = st.channelId || CMCC_CHANNEL;
    var actUrl = CMCC_BASE + "/" + CMCC_HUB + "/qwhdmark/" + activityId + "?channelId=" + channelId;
    var loginUrl = CMCC_BASE + "/qwhdsso/login?dlwmh=true&actUrl=" + encodeURIComponent(actUrl);
    var res = await $task.fetch({
        url: loginUrl,
        method: "GET",
        headers: {
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh-Hans;q=0.9",
            "User-Agent": st.h5Ua || CMCC_H5_UA
        }
    });
    if (res.statusCode < 200 || res.statusCode >= 300) throw new Error("登录页 HTTP " + res.statusCode);
    var html = String(res.body || "");
    var m = /loginPath\s*=\s*['"]([^'"]+)['"]/.exec(html);
    if (!m) m = /(\/appTokenLogin\?sid=[A-Za-z0-9]+)/.exec(html);
    if (!m) throw new Error("登录页未返回 sid");
    var p = m[1];
    if (p.charAt(0) !== "/") p = "/" + p;
    if (p.indexOf("/qwhdsso/") !== 0) p = "/qwhdsso" + p;
    return { url: CMCC_BASE + p, actUrl: actUrl, loginUrl: loginUrl };
}

async function cmccPostLogin(st, lp, kind, value) {
    var base = cmccEnsureBase(st);
    var body = {
        jwtToken: kind === "jwt" ? value : null,
        token: kind === "jwt" ? "" : value,
        provinceCode: base.provinceCode,
        cityCode: base.cityCode,
        userCheckId: base.userCheckId,
        carrierOperator: base.carrierOperator || "002",
        appVersionCode: base.appVersionCode || "12.5.9",
        took: 60 + Math.floor(Math.random() * 300)
    };
    var res = await $task.fetch({
        url: lp.url,
        method: "POST",
        headers: {
            "Accept": "*/*",
            "Content-Type": "application/json;charset=UTF-8",
            "Origin": CMCC_BASE,
            "Referer": lp.loginUrl,
            "Accept-Language": "zh-CN,zh-Hans;q=0.9",
            "User-Agent": st.h5Ua || CMCC_H5_UA
        },
        body: JSON.stringify(body)
    });
    var json = null;
    try { json = JSON.parse(res.body || ""); } catch (e) {}
    if (!json) throw new Error("登录返回无法解析（HTTP " + res.statusCode + "）");
    return json;
}

async function cmccMint(st) {
    var now = Date.now();
    if (!cmccMintAllowed(st)) throw new Error("缺少可用的自动登录模板，请冷启动中国移动 App 一次");
    if (st.blockedUntil && Number(st.blockedUntil) > now) throw new Error("登录风控静默中，暂不自动刷新 CK");
    if (st.mintAt && now - Number(st.mintAt) < 10 * 60 * 1000) throw new Error("距上次自动刷新不足 10 分钟");
    var url = st.tplUrl || "https://client.app.coc.10086.cn/biz-orange/LN/uamrandcodelogin/autoLogin";
    var plain = String(st.tpl || "");
    var xk = String(st.xk || "");
    var ts = String(now);
    var nonce = String(10000000 + Math.floor(Math.random() * 90000000));
    var jsid = cmccUuid();
    var path = url.replace(/^https?:\/\/[^/]+/, "");
    var tok = cmB64Enc(CM_AES.encrypt(cmUtf8Enc(xk + "_" + path + "_" + ts + "_" + nonce), cmccBytes(CMCC_TOK_KEY), cmccBytes(CMCC_TOK_IV)));
    var xs = cmMd5(url + "_" + plain + "_" + CMCC_SALT);
    var sign = cmMd5(tok + "_" + ts + "_" + nonce + "_" + jsid);
    var payload = cmccAesEncStr(plain, CMCC_REQ_KEY, CMCC_REQ_IV);
    st.mintAt = now;
    cmccSave(st);
    var res = await $task.fetch({
        url: url,
        method: "POST",
        headers: {
            "Accept": "*/*",
            "xs": xs,
            "x-sign": sign,
            "x-nonce": nonce,
            "x-token": tok,
            "x-qen": "14",
            "x-time": ts,
            "Accept-Encoding": "deflate",
            "Accept-Language": "zh-Hans-CN;q=1",
            "Content-Type": "application/Json",
            "User-Agent": st.tplUa || CMCC_APP_UA,
            "Cookie": "JSESSIONID=" + jsid + "; UID=placeholder"
        },
        body: payload
    });
    var dec = cmccAesDecStr(res.body, CMCC_RESP_KEY, CMCC_REQ_IV);
    var obj = null;
    try { obj = JSON.parse(dec || ""); } catch (e) {}
    if (!obj) throw new Error("自动登录返回无法解密（HTTP " + res.statusCode + "）");
    var code = String(obj.retCode || "");
    if (code !== "000000") {
        var block = 0;
        if (code === "214100") block = 2 * 3600 * 1000;
        else if (code === "214103") block = 24 * 3600 * 1000;
        else if (code === "213245") block = 2 * 3600 * 1000;
        else if (code === "233031") block = 10 * 60 * 1000;
        else if (code === "420000") block = 2 * 3600 * 1000;
        if (block) {
            st.blockedUntil = Date.now() + block;
            st.blockedCode = code;
            cmccSave(st);
        }
        throw new Error("自动登录失败：" + code + " " + (obj.retDesc || ""));
    }
    var at = cmccAppTokenFromHeaders(res.headers);
    if (!at) throw new Error("自动登录未返回新的 App 会话");
    st.appToken = at;
    st.appTokenAt = Date.now();
    st.blockedUntil = 0;
    st.blockedCode = "";
    cmccSave(st);
    cmccLog("已自动刷新 App CK");
    return at;
}

async function cmccEstablish(st, force) {
    var now = Date.now();
    if (!force && st.h5Cookie && st.referer && now - Number(st.h5At || 0) < 20 * 60 * 1000) {
        return { cookie: st.h5Cookie, referer: st.referer };
    }
    var lp = await cmccGetLoginPage(st);
    var resp = null;
    if (st.jwt) {
        resp = await cmccPostLogin(st, lp, "jwt", st.jwt);
        if (resp.code !== "SUCCESS") resp = null;
    }
    if (!resp && st.appToken) {
        resp = await cmccPostLogin(st, lp, "token", st.appToken);
        if (resp.code !== "SUCCESS") resp = null;
    }
    if (!resp) {
        var fresh = await cmccMint(st);
        resp = await cmccPostLogin(st, lp, "token", fresh);
        if (resp.code !== "SUCCESS") throw new Error("App 登录失败：" + (resp.code || "") + " " + (resp.msg || ""));
    }
    var data = resp.data || {};
    if (!data.url) throw new Error("登录响应缺少活动页地址");
    if (data.jwt) {
        st.jwt = String(data.jwt);
        st.jwtAt = now;
    }
    var res = await $task.fetch({
        url: data.url,
        method: "GET",
        headers: {
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh-Hans;q=0.9",
            "User-Agent": st.h5Ua || CMCC_H5_UA
        }
    });
    if (res.statusCode < 200 || res.statusCode >= 400) throw new Error("活动页 HTTP " + res.statusCode);
    var map = cmccCookieMap(cmccHeader(res.headers, "set-cookie"));
    if (!map.QWHD_SESSION_TOKEN) throw new Error("活动会话未下发 QWHD_SESSION_TOKEN");
    var parts = [];
    if (map.qwhd_center_router) parts.push("qwhd_center_router=" + map.qwhd_center_router);
    if (map.yx) parts.push("yx=" + map.yx);
    parts.push("QWHD_SESSION_TOKEN=" + map.QWHD_SESSION_TOKEN);
    st.h5Cookie = parts.join("; ");
    st.h5Token = map.QWHD_SESSION_TOKEN;
    st.h5At = now;
    st.referer = data.url;
    cmccSave(st);
    cmccLog("活动 CK 已刷新");
    cmccLearnParams("", data.url);
    return { cookie: st.h5Cookie, referer: data.url };
}

async function cmccMarkApi(st, session, path, body) {
    var res = await $task.fetch({
        url: CMCC_BASE + "/" + CMCC_HUB + "/api/mark/" + path,
        method: "POST",
        headers: {
            "Accept": "*/*",
            "Content-Type": "application/json;charset=UTF-8",
            "Origin": CMCC_BASE,
            "Referer": session.referer,
            "login-check": "1",
            "x-requested-with": "XMLHttpRequest",
            "Accept-Language": "zh-CN,zh-Hans;q=0.9",
            "User-Agent": st.h5Ua || CMCC_H5_UA,
            "Cookie": session.cookie
        },
        body: JSON.stringify(body || {})
    });
    if (res.statusCode < 200 || res.statusCode >= 300) throw new Error("接口 HTTP " + res.statusCode);
    var json = null;
    try { json = JSON.parse(res.body || ""); } catch (e) {}
    if (!json) throw new Error("接口返回无法解析");
    var map = cmccCookieMap(cmccHeader(res.headers, "set-cookie"));
    if (map.QWHD_SESSION_TOKEN) {
        var parts = [];
        if (map.qwhd_center_router) parts.push("qwhd_center_router=" + map.qwhd_center_router);
        if (map.yx) parts.push("yx=" + map.yx);
        parts.push("QWHD_SESSION_TOKEN=" + map.QWHD_SESSION_TOKEN);
        st.h5Cookie = parts.join("; ");
        st.h5Token = map.QWHD_SESSION_TOKEN;
        st.h5At = Date.now();
        cmccSave(st);
        if (session) session.cookie = st.h5Cookie;
    }
    return json;
}

function cmccStoredSession(st) {
    if (st && st.h5Cookie && st.referer) return { cookie: st.h5Cookie, referer: st.referer };
    return null;
}

function cmccSignedToday(data, today) {
    var list = data && Array.isArray(data.markstatus) ? data.markstatus : [];
    for (var i = 0; i < list.length; i++) {
        if (String(list[i].date) === today && (String(list[i].status) === "1" || String(list[i].status) === "2")) return true;
    }
    return false;
}

function cmccMarkOk(mark) {
    return !!mark && (mark.code === "SUCCESS" || mark.status === "HAVE_MARKED" || /已签/.test(String(mark.msg || "")));
}

function cmccMarkError(mark) {
    if (!mark) return "无返回";
    return ((mark.code || "") + " " + (mark.status || "") + " " + (mark.msg || "")).trim() || "无返回";
}

async function cmccSafeMark(st, session, path, body) {
    try {
        return await cmccMarkApi(st, session, path, body);
    } catch (e) {
        var msg = cmccError(e);
        return { code: /HTTP (401|403)/.test(msg) ? "__AUTH__" : "__ERR__", msg: msg };
    }
}


// 签到时间参数（模块环境变量签到小时/分钟，默认 8:05）+ 小组件数据
function cmccSignTime(){var h=8,m=5;try{var eh=parseInt(CTX&&CTX.env&&CTX.env['签到小时'],10),em=parseInt(CTX&&CTX.env&&CTX.env['签到分钟'],10);if(eh>=0&&eh<=23)h=eh;if(em>=0&&em<=59)m=em;}catch(e){}return{h:h,m:m};}
// extra 按功能名合并：同名新行替换旧行、其他功能明细保留（槽位轮只跑子集，
// 直接覆盖会把主轮全套明细冲掉只剩槽位那一条）。feat 行内含「；」，
// 按已知功能名前缀切分条目，后续片段归属上一条目。
function cmccMergeExtra(oldExtra,newExtra){
  var NAMES=['领奖','周三充值日打卡','周三抢券','AI豆任务','天天大转盘','AI豆苗养成记','周末拓展活动',
    '周六游戏中心抽奖','周六抽奖','周日抽奖','灵犀福利官','灵犀口令抢券','福利中心活动',
    'AI豆兑换话费券','限时秒杀抢券','全套功能','签到任务'];
  function parse(x){var items=[],cur=null;
    String(x||'').split('；').forEach(function(seg){seg=seg.trim();if(!seg)return;
      var hit=null;for(var i=0;i<NAMES.length;i++){if(seg.indexOf(NAMES[i]+'：')===0){hit=NAMES[i];break;}}
      if(hit){cur={name:hit,text:seg};items.push(cur);}
      else if(cur){cur.text+='；'+seg;}
      else{cur={name:'',text:seg};items.push(cur);}});
    return items;}
  var merged=parse(oldExtra);
  parse(newExtra).forEach(function(it){
    if(it.name){for(var i=0;i<merged.length;i++){if(merged[i].name===it.name){merged[i]=it;return;}}}
    merged.push(it);});
  return merged.map(function(it){return it.text;}).join('；');
}
function cmccSaveDaily(gain,status,extra,acc,phone,merge){
  try{var t=new Date();var z=function(n){return String(n).padStart(2,'0');};
  var today=t.getFullYear()+'-'+z(t.getMonth()+1)+'-'+z(t.getDate());var st=cmccSignTime();
  var g=gain||'',ex=extra||'';
  try{var old=CTX.storage.getJSON('cmcc_egern_daily_v1');
    if(old&&old.date===today){
      // 通用文案不覆盖今日具体获得（槽位轮/已签轮 gain 常只是「今日已签到」）
      if((!g||g==='今日已签到'||g==='签到成功')&&old.gain&&old.gain!=='今日已签到'&&old.gain!=='签到成功')g=old.gain;
      if(merge)ex=cmccMergeExtra(old.extra||'',ex);
      else if(!ex)ex=old.extra||'';
    }}catch(e){}
  CTX.storage.setJSON('cmcc_egern_daily_v1',{date:today,gain:g,status:status||'',extra:ex,acc:acc==null?'':String(acc),phone:phone||'',signTime:z(st.h)+':'+z(st.m),updatedAt:today+' '+z(t.getHours())+':'+z(t.getMinutes())});}catch(e){}
}


function cmccLocalToday(){
  var n=new Date();var z=function(x){return String(x).padStart(2,'0');};
  return n.getFullYear()+'-'+z(n.getMonth()+1)+'-'+z(n.getDate());
}
// 只判断不记账：attempt 在真正拿到锁、开始跑时才记（cmccMarkAttempt），
// 免得手动任务占着锁时 cron 白白消耗掉一次 30 分钟节流窗口。
function cmccCronDue(){
  var st=cmccSignTime();var n=new Date();
  if(n.getHours()*60+n.getMinutes()<st.h*60+st.m)return false;
  var today=cmccLocalToday();
  // 今日已签/成功后全天跳过：小组件日记录与主状态 lastDate 任一命中都不再每分钟重跑
  try{var d=CTX.storage.getJSON('cmcc_egern_daily_v1');if(d&&d.date===today)return false;}catch(e){}
  try{var s=cmccLoad();if(s&&s.lastDate===cmccToday()&&s.lastResult)return false;}catch(e){}
  try{var a=CTX.storage.getJSON('cmcc_egern_attempt_v1');if(a&&a.ts&&n.getTime()-a.ts<30*60*1000)return false;}catch(e){}
  return true;
}
function cmccMarkAttempt(){
  try{CTX.storage.setJSON('cmcc_egern_attempt_v1',{ts:Date.now(),date:cmccLocalToday()});}catch(e){}
}
// 运行锁：cron 与手动入口共用，防叠跑。锁带时间戳，超过 CMCC_LOCK_STALE_MS 视为上轮被杀残留、自动接管，
// 不会因为一次超时被平台强杀就永久锁死。storage 非原子操作，属尽力而为。
function cmccAcquireLock(){
  var now=Date.now();
  try{
    var cur=CTX.storage.getJSON('cmcc_egern_lock_v1');
    if(cur&&cur.ts&&now-Number(cur.ts)<CMCC_LOCK_STALE_MS)return null;
    var token=now+'-'+Math.random().toString(36).slice(2,10);
    CTX.storage.setJSON('cmcc_egern_lock_v1',{ts:now,token:token});
    return token;
  }catch(e){return 'nolock-'+now;}
}
function cmccReleaseLock(token){
  try{
    var cur=CTX.storage.getJSON('cmcc_egern_lock_v1');
    if(cur&&cur.token===token)CTX.storage.setJSON('cmcc_egern_lock_v1',{ts:0,token:''});
  }catch(e){}
}

// ===== A组移植：周三充值日打卡 / 周三抢券 / 限时秒杀抢券 / AI豆兑换话费券 =====
// 拼进 cmcc-egern.js 使用（放在 cmccTask 之前、export default 之前即可）。
// 依赖现有文件已有：$task.fetch、cmccSave、cmccSleep、cmccToday、cmccError、
// cmccCookieMap、cmccHeader、cmccPostLogin、cmccMint、cmccMarkApi、cmccRemainingMs、
// CMCC_BASE、CMCC_H5_UA。每个功能一个 async function cmccFeatX(st, session)，
// 返回结果字符串；硬失败抛错，正常未到时间/无可兑等返回原因字符串。
// 不做真实充值/付费：czhf（充值满10元）、yqyh（邀请助力）一律跳过；
// AI豆兑换只消耗签到AI豆（积分），不涉及现金。

var CMCC_WED_ACT_URL = "https://wx.10086.cn/hlwyxhdhub/act-wedrecharge/1024101716?pageId=1849008675699650560&channelId=P00000093619";
var CMCC_WED_API = CMCC_BASE + "/hlwyxhdhub/api/wedrecharge";
// 周三抢券场次兜底（服务端 rec_login 下发 seckillTime 时以服务端为准；
// mli84 实测未下发时 App 只显示 08:00 一场，前端兜底的 [8,12,18] 不采信）
var CMCC_WED_GRAB_FALLBACK_HOURS = [8];
var CMCC_WED_GRAB_WINDOW_MS = 10 * 60 * 1000; // 开场后 10 分钟内调用才开火
var CMCC_FEAT_WAIT_MAX_MS = 90 * 1000;        // 距开场 <=90 秒才在函数内等（cron 须提前调度）

function cmccFeatLeftMs() {
    try { return typeof cmccRemainingMs === "function" ? cmccRemainingMs() : Infinity; }
    catch (e) { return Infinity; }
}
function cmccBjNow() { return new Date(Date.now() + 8 * 3600 * 1000); } // 用 getUTC* 读北京时间

// ---- cookie jar（Egern $task.fetch 无 cookie jar，必须手动合并 set-cookie）----
function cmccMergeCookieStr(oldStr, setCookieRaw) {
    var map = cmccCookieMap(oldStr || "");
    var add = cmccCookieMap(setCookieRaw || "");
    Object.keys(add).forEach(function (k) { if (add[k]) map[k] = add[k]; });
    return Object.keys(map).map(function (k) { return k + "=" + map[k]; }).join("; ");
}

// ---- 周三充值日会话（hlwyxhdhub，落 HLWHD_SESSION_TOKEN，与签到 qwhdhub 不同 hub）----
// 同一 jwt/appToken 跨 hub 通用，复用现有 cmccPostLogin / cmccMint；
// 只是 actUrl 换成周三活动页。缓存 20 分钟（会话 cookie 约 30 分钟滑动有效）。
async function cmccEstablishWed(st, session) {
    var now = Date.now();
    if (st.wedCookie && st.wedReferer && now - Number(st.wedAt || 0) < 20 * 60 * 1000) {
        return { cookie: st.wedCookie, referer: st.wedReferer };
    }
    var loginUrl = CMCC_BASE + "/qwhdsso/login?dlwmh=true&actUrl=" + encodeURIComponent(CMCC_WED_ACT_URL);
    var res = await $task.fetch({
        url: loginUrl, method: "GET",
        headers: { "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                   "Accept-Language": "zh-CN,zh-Hans;q=0.9", "User-Agent": st.h5Ua || CMCC_H5_UA }
    });
    if (res.statusCode < 200 || res.statusCode >= 300) throw new Error("周三登录页 HTTP " + res.statusCode);
    var m = /loginPath\s*=\s*['"]([^'"]+)['"]/.exec(String(res.body || ""));
    if (!m) m = /(\/appTokenLogin\?sid=[A-Za-z0-9]+)/.exec(String(res.body || ""));
    if (!m) throw new Error("周三登录页未返回 sid");
    var p = m[1];
    if (p.charAt(0) !== "/") p = "/" + p;
    if (p.indexOf("/qwhdsso/") !== 0) p = "/qwhdsso" + p;
    var lp = { url: CMCC_BASE + p, loginUrl: loginUrl };

    var resp = null;
    if (st.jwt) { resp = await cmccPostLogin(st, lp, "jwt", st.jwt); if (resp.code !== "SUCCESS") resp = null; }
    if (!resp && st.appToken) { resp = await cmccPostLogin(st, lp, "token", st.appToken); if (resp.code !== "SUCCESS") resp = null; }
    if (!resp) {
        var fresh = await cmccMint(st); // 自动登录模板现签（受现有风控静默/10分钟节流约束）
        resp = await cmccPostLogin(st, lp, "token", fresh);
        if (resp.code !== "SUCCESS") throw new Error("周三 App 登录失败：" + (resp.code || "") + " " + (resp.msg || ""));
    }
    var data = resp.data || {};
    if (!data.url) throw new Error("周三登录响应缺少活动页地址");
    if (data.jwt) { st.jwt = String(data.jwt); st.jwtAt = now; }
    var page = await $task.fetch({
        url: data.url, method: "GET",
        headers: { "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                   "Accept-Language": "zh-CN,zh-Hans;q=0.9", "User-Agent": st.h5Ua || CMCC_H5_UA }
    });
    if (page.statusCode < 200 || page.statusCode >= 400) throw new Error("周三活动页 HTTP " + page.statusCode);
    // 先带上签到会话 cookie（yuri 文档称该 hub 鉴权也认 QWHD cookie），再合并本 hub 下发的
    var cookie = cmccMergeCookieStr(session && session.cookie ? session.cookie : "",
                                     cmccHeader(page.headers, "set-cookie"));
    if (!/SESSION_TOKEN=/.test(cookie)) throw new Error("周三活动会话未下发 SESSION_TOKEN");
    st.wedCookie = cookie; st.wedReferer = data.url; st.wedAt = now;
    cmccSave(st);
    return { cookie: cookie, referer: data.url };
}

// wedrecharge 接口：成功码字符串 "0"（区别于 qwhdhub 的 SUCCESS）；
// signFinishTask 实测可能回纯文本 "success"，两种都认。raw=true 时不抛业务码（抢券要看原始码）。
async function cmccWedApi(st, ws, path, body, raw) {
    var res = await $task.fetch({
        url: CMCC_WED_API + "/" + path, method: "POST",
        headers: { "Accept": "*/*", "Content-Type": "application/json;charset=UTF-8",
                   "Origin": CMCC_BASE, "Referer": ws.referer, "login-check": "1",
                   "x-requested-with": "XMLHttpRequest", "Accept-Language": "zh-CN,zh-Hans;q=0.9",
                   "User-Agent": st.h5Ua || CMCC_H5_UA, "Cookie": ws.cookie },
        body: JSON.stringify(body || {})
    });
    ws.cookie = cmccMergeCookieStr(ws.cookie, cmccHeader(res.headers, "set-cookie"));
    st.wedCookie = ws.cookie; st.wedAt = Date.now(); cmccSave(st);
    if (res.statusCode < 200 || res.statusCode >= 300) throw new Error("周三接口 " + path + " HTTP " + res.statusCode);
    var text = String(res.body || "").trim();
    if (text === "success") return { code: "0", msg: "success", data: {} };
    var json = null;
    try { json = JSON.parse(text); } catch (e) {}
    if (!json) throw new Error("周三接口 " + path + " 返回无法解析");
    if (!raw && String(json.code) !== "0" && json.code !== "SUCCESS") {
        throw new Error(path + " 失败：" + (json.code || "") + " " + (json.msg || ""));
    }
    return json;
}

// 进页握手：不先调 rec_login，后续接口会回「FAILED 插件中不包含此路径」（yuri 抓包实证）
async function cmccWedRecLogin(st, ws) {
    var res = await $task.fetch({
        url: CMCC_WED_API + "/_pub/rec_login", method: "GET",
        headers: { "Accept": "*/*", "Origin": CMCC_BASE, "Referer": ws.referer, "login-check": "1",
                   "x-requested-with": "XMLHttpRequest", "Accept-Language": "zh-CN,zh-Hans;q=0.9",
                   "User-Agent": st.h5Ua || CMCC_H5_UA, "Cookie": ws.cookie }
    });
    ws.cookie = cmccMergeCookieStr(ws.cookie, cmccHeader(res.headers, "set-cookie"));
    st.wedCookie = ws.cookie; st.wedAt = Date.now(); cmccSave(st);
    var json = null;
    try { json = JSON.parse(res.body || ""); } catch (e) {}
    return (json && json.data) || {};
}

// ===== 功能1：周三充值日打卡 =====
// yuri 实测链路：querySignActInfo 查 isTodaySign → signFinishTask({taskId:"llym"})
// → 回读；仍未签再补一个 taskType=5 的手动打卡任务（ljdk2/4/6/7，只报一个）→ 回读。
// 注意：mli84 的拼图组接口（queryPictureActInfo/taskList/finishTask/drawPicture/
// receiveNew）在 yuri 真实抓包中从未出现，已停用，本移植不含拼图抽奖/领券。
async function cmccFeatWedClock(st, session) {
    var ws = await cmccEstablishWed(st, session);
    await cmccWedRecLogin(st, ws);
    var qa = await cmccWedApi(st, ws, "queryActivityInfo", {}, true); // 进页登记
    if (String(qa.code) === "GOTO_LOGIN" || /需要去登录|GOTO_LOGIN/.test(String(qa.msg || ""))) {
        // 登录态通道不对：清周三会话缓存，重新换票再试一次（CK规则：失效才刷新）
        st.wedCookie = ""; st.wedReferer = ""; st.wedAt = 0; cmccSave(st);
        ws = await cmccEstablishWed(st, session);
        await cmccWedRecLogin(st, ws);
        qa = await cmccWedApi(st, ws, "queryActivityInfo", {}, true);
        if (String(qa.code) === "GOTO_LOGIN" || /需要去登录|GOTO_LOGIN/.test(String(qa.msg || ""))) {
            var dow = cmccBjNow().getUTCDay();
            return dow === 3 ? "登录态未就绪，本次跳过（进一次中国移动App周三充值日页面刷新后再跑）"
                             : "今天不是周三，登录态未就绪，本次跳过（周三再跑）";
        }
    }
    var state = (await cmccWedApi(st, ws, "querySignActInfo", {})).data || {};
    function signed(s) { return String(s && s.isTodaySign) === "1" || String(s && s.isTodaySign) === "true"; }
    function tasksOf(s) {
        var t = (s && s.taskList) || [];
        if (!Array.isArray(t)) t = t.taskList || t.tasks || [];
        return Array.isArray(t) ? t : [];
    }
    var lines = [];
    if (signed(state)) {
        return "周三充值日：今日已打卡（连签 " + (state.signTimes || "?") + " 天）";
    }
    var ok = false, lastErr = "";
    for (var i = 0; i < 3 && !ok; i++) {
        try { await cmccWedApi(st, ws, "signFinishTask", { taskId: "llym" }); ok = true; }
        catch (e) {
            lastErr = cmccError(e);
            if (!/160030/.test(lastErr) || i === 2) break;
            await cmccSleep(1200);
        }
    }
    lines.push(ok ? "已上报浏览签到页任务 llym" : "llym 上报失败：" + lastErr);
    var final = (await cmccWedApi(st, ws, "querySignActInfo", {})).data || {};
    if (!signed(final)) {
        var todo = tasksOf(final).filter(function (t) {
            return String(t.taskType) === "5" && t.taskId && String(t.status) !== "2" &&
                   ["yqyh", "czhf", "dlhd"].indexOf(String(t.taskId)) < 0;
        }).sort(function (a, b) { return (a.order || 99) - (b.order || 99); });
        if (todo.length) {
            try {
                await cmccWedApi(st, ws, "signFinishTask", { taskId: String(todo[0].taskId) });
                lines.push("已补报手动打卡任务 " + todo[0].taskId);
                final = (await cmccWedApi(st, ws, "querySignActInfo", {})).data || {};
            } catch (e) { lines.push("手动打卡任务上报失败：" + cmccError(e)); }
        } else lines.push("无可上报的手动打卡任务（都已做过）");
    }
    return "周三充值日打卡：" + (signed(final) ? "成功（连签 " + (final.signTimes || "?") + " 天）" : "未确认签上") +
           "；" + lines.join("；");
}

// ===== 功能2：周三抢券（周三充值日秒杀场次 drawPrize）=====
// 两源冲突，如实标注：mli84 称 POST drawPrize {} 未开场回 160001「活动还未开始」、
// 开场 code=0 带 actPrizes；yuri 称 drawPrize 的 constId 由前端现场生成、来源
// 未确认，暂不自动化。本实现按 mli84 打法尽力一试：若 queryDrawPrizeInfo /
// rec_login 下发 constId 就带上，否则发 {}；未实测验证，抢不到会如实报原始码。
// 调用时机：周三开场前 <=90 秒（函数内等到点）或开场后 10 分钟内；其余时间只报状态不开火。
async function cmccFeatWedGrab(st, session) {
    var bj = cmccBjNow();
    if (bj.getUTCDay() !== 3) return "周三抢券：今天不是周三，未开火";
    var ws = await cmccEstablishWed(st, session);
    var rec = await cmccWedRecLogin(st, ws);
    var hours = (Array.isArray(rec.seckillTime) && rec.seckillTime.length)
        ? rec.seckillTime.map(function (h) { return parseInt(h, 10); }).filter(function (h) { return h >= 0 && h <= 23; })
        : CMCC_WED_GRAB_FALLBACK_HOURS;
    // 服务器校时
    var info = (await cmccWedApi(st, ws, "queryDrawPrizeInfo", {})).data || {};
    var srvMs = Number(info.currentTime) || Date.now();
    var offset = srvMs - Date.now();
    var srvBj = new Date(srvMs + 8 * 3600 * 1000);
    var dayStartSrv = srvMs - ((srvBj.getUTCHours() * 3600 + srvBj.getUTCMinutes() * 60 + srvBj.getUTCSeconds()) * 1000 + srvBj.getUTCMilliseconds());
    var target = null;
    for (var i = 0; i < hours.length; i++) {
        var t = dayStartSrv + hours[i] * 3600 * 1000;
        if (srvMs <= t + CMCC_WED_GRAB_WINDOW_MS) { target = t; break; }
    }
    var prizes = (rec.Seckillnfos || []).map(function (p) { return p.name || ""; }).filter(Boolean).join("、");
    if (target === null) {
        return "周三抢券：今日场次（" + hours.map(function (h) { return h + ":00"; }).join("/") + "）已过，未开火" +
               (prizes ? "；奖品：" + prizes : "");
    }
    var waitMs = target - 400 - (Date.now() + offset); // 提前 0.4 秒开火抵消 RTT
    if (waitMs > CMCC_FEAT_WAIT_MAX_MS) {
        return "周三抢券：距开场还有 " + Math.round(waitMs / 60000) + " 分钟，未开火（请在开场前 90 秒内调度）" +
               (prizes ? "；奖品：" + prizes : "");
    }
    if (waitMs > 0) {
        if (waitMs > cmccFeatLeftMs() - 5000) return "周三抢券：任务时限不足以等到开场，未开火";
        await cmccSleep(waitMs);
    }
    var payload = {};
    var constId = info.constId || rec.constId || "";
    if (constId) payload.constId = constId;
    var last = "", fired = 0, maxAttempts = 20;
    for (var a = 1; a <= maxAttempts; a++) {
        if (cmccFeatLeftMs() < 3000) break;
        fired = a;
        var resp;
        try { resp = await cmccWedApi(st, ws, "drawPrize", payload, true); }
        catch (e) { resp = { code: "EXC", msg: cmccError(e) }; }
        var code = String(resp.code), msg = resp.msg || "";
        if (code === "0" || code === "SUCCESS") {
            var got = ((resp.data || {}).actPrizes || []).map(function (p) {
                return (p.prizeName || p.shortName || p.name || "") + (p.subTitle ? "（" + p.subTitle + "）" : "");
            }).filter(Boolean).join("、");
            return "周三抢券：抢中" + (got ? " " + got : "") + "（第 " + a + " 发）";
        }
        last = code + " " + msg;
        if (code === "160002") break; // 无库存，停手
        await cmccSleep(350);
    }
    return "周三抢券：未抢中，共 " + fired + " 发，最后响应 " + last +
           (constId ? "" : "（未下发 constId，按空参打的，未验证）");
}

// ===== 功能3：限时秒杀抢券（签到有礼 markSeckill，与签到同一 qwhdhub 会话）=====
// sysTime 校时 → secConfig 选场（进行中优先；下一场 <=90 秒内等到点，更远只报场次）
// → todayMarkStatus 资格（未签先 domark 补签）→ redeem 连发（默认 6 发，防风控）。
// leaveStock=0 不硬拦：yuri 实测库存显示 0 时 redeem 仍可能 SUCCESS。
async function cmccFeatSeckill(st, session) {
    if (!session) throw new Error("限时秒杀：缺少签到会话 session");
    var sys = await cmccMarkApi(st, session, "markSeckill/sysTime", {});
    var srvMs = sys && sys.data && Number(sys.data.sysTime) ? Number(sys.data.sysTime) : Date.now();
    var offset = srvMs - Date.now();
    var cfg = await cmccMarkApi(st, session, "markSeckill/secConfig", {});
    var zones = cfg && cfg.data && cfg.data.secKillData && cfg.data.secKillData.secKillZones;
    if (!Array.isArray(zones) || !zones.length) {
        return "限时秒杀：secConfig 未返回场次（活动未配置/已结束/风控）" +
               (cfg && cfg.msg ? "：" + cfg.msg : "");
    }
    function fmt(ms) {
        var d = new Date(ms + 8 * 3600 * 1000), z = function (n) { return String(n).padStart(2, "0"); };
        return z(d.getUTCMonth() + 1) + "-" + z(d.getUTCDate()) + " " + z(d.getUTCHours()) + ":" + z(d.getUTCMinutes());
    }
    var zone = null, active = false;
    for (var i = 0; i < zones.length; i++) {
        if (Number(zones[i].startTime) <= srvMs && srvMs <= Number(zones[i].endTime)) { zone = zones[i]; active = true; break; }
    }
    if (!zone) {
        var up = zones.filter(function (z) { return Number(z.startTime) > srvMs; })
                      .sort(function (a, b) { return Number(a.startTime) - Number(b.startTime); });
        zone = up[0] || null;
    }
    if (!zone) return "限时秒杀：场次全部已结束";
    var prize = zone.prize || {};
    var head = "限时秒杀 " + fmt(Number(zone.startTime)) + " 场「" + (prize.name || "?") + "」";
    if (String(prize.status) === "1") return head + "：本场已抢到，无需再抢";
    var waitMs = Number(zone.startTime) - 400 - (Date.now() + offset);
    if (!active && waitMs > CMCC_FEAT_WAIT_MAX_MS) {
        return head + "：距开抢还有 " + Math.round(waitMs / 60000) + " 分钟，未开火（请在开抢前 90 秒内调度）" +
               "；库存 " + (prize.leaveStock == null ? "未知" : prize.leaveStock);
    }
    // 资格 = 当日已签到
    var elig = await cmccMarkApi(st, session, "markSeckill/todayMarkStatus", {});
    if (!(elig && elig.data && elig.data.markStatus === "marked")) {
        try { await cmccMarkApi(st, session, "mark31/domark", { date: cmccToday() }); } catch (e) {}
        elig = await cmccMarkApi(st, session, "markSeckill/todayMarkStatus", {});
        if (!(elig && elig.data && elig.data.markStatus === "marked")) {
            return head + "：今日未签到且补签未成功，无参与资格，未开火";
        }
    }
    if (!active && waitMs > 0) {
        if (waitMs > cmccFeatLeftMs() - 5000) return head + "：任务时限不足以等到开抢，未开火";
        await cmccSleep(waitMs);
    }
    var STOP = { PRIZE_NO_STOCK: "券已抢完", ZONE_TODAY_COMPLETE: "今日已中过",
                 PRIZE_LIMIT_DAY: "当日中奖次数已用完", PRIZE_LIMIT_MONTH: "当月中奖次数已用完",
                 PRIZE_RESTRIC_LIMIT: "活动期间中奖次数已达上限", WORK_ORDER_RESTRIC_LIMIT: "工单限流（风控）" };
    var payload = { secId: String(zone.id), prizeId: String(prize.id) };
    var last = "", fired = 0, maxAttempts = 6;
    for (var a = 1; a <= maxAttempts; a++) {
        if (Date.now() + offset > Number(zone.endTime)) { last = "场次窗口已结束"; break; }
        if (cmccFeatLeftMs() < 3000) { last = "任务时限已到"; break; }
        fired = a;
        var resp;
        try { resp = await cmccMarkApi(st, session, "markSeckill/redeem", payload); }
        catch (e) { resp = { code: "EXC", msg: cmccError(e) }; }
        if (resp.code === "SUCCESS") return head + "：抢中（第 " + a + " 发），去 App「我的奖品」核销";
        last = ((resp.status || resp.code || "") + " " + (resp.msg || "")).trim();
        if (STOP[resp.status]) return head + "：" + STOP[resp.status] + "（第 " + a + " 发）";
        await cmccSleep(resp.status === "NOT_TIME_IN" ? 60 : 350);
    }
    return head + "：未抢中，共 " + fired + " 发，最后响应 " + last;
}

// ===== 功能4：AI豆兑换话费券（签到专属AI豆商城，与签到同一 qwhdhub 会话）=====
// 只兑话费券、面额从高到低顶格：5元→2元→1.5元→1元；0.5元档与充值加赠券不兑。
// 库存 <=100 视为抢光（前端同款判定）；每兑一张重取余额/状态；重复运行幂等。
async function cmccFeatGoldExchange(st, session) {
    if (!session) throw new Error("AI豆兑换：缺少签到会话 session");
    var TIERS = ["5元话费券", "2元话费券", "1.5元话费券", "1元话费券"];
    var MIN_STOCK = 100;
    async function fetchState() {
        var resp = await cmccMarkApi(st, session, "task/getExchangeList", { channel: "app" });
        var data = (resp && resp.data) || {};
        return { balance: Number(data.currentFee) || 0, data: data,
                 prizes: Array.isArray(data.prizes) ? data.prizes : [] };
    }
    var first = await fetchState();
    var lines = ["AI豆余额 " + first.balance + "（累计 " + (Number(first.data.totalFee) || 0) +
                 "，已兑 " + (Number(first.data.exchangeFee) || 0) + "）"];
    TIERS.forEach(function (name) {
        var p = first.prizes.filter(function (x) { return x.name === name; })[0];
        if (!p) return;
        var stock = Number(p.stock) || 0;
        var state = p.status === "WITHOUT" ? (stock <= MIN_STOCK ? "已抢光" : "可兑")
                  : p.status === "USED" ? "已兑过" : (p.status || "?");
        lines.push(name + " " + (Number(p.cost) || 0) + "豆 库存 " + stock + "（" + state + "）");
    });
    var exchanged = [], failed = [], soldOut = {}, doneIds = {};
    for (var round = 0; round < 8; round++) {
        if (cmccFeatLeftMs() < 3000) { lines.push("任务时限已到，停止兑换"); break; }
        var cur = round === 0 ? first : await fetchState();
        var target = null;
        for (var i = 0; i < TIERS.length; i++) {
            var p = cur.prizes.filter(function (x) { return x.name === TIERS[i]; })[0];
            if (!p || soldOut[p.id] || doneIds[p.id] || p.status !== "WITHOUT") continue;
            if ((Number(p.stock) || 0) <= MIN_STOCK) continue;
            if ((Number(p.cost) || 0) > cur.balance) continue;
            target = p; break;
        }
        if (!target) break;
        var chk = await cmccMarkApi(st, session, "task/checkStock", { prizeId: target.id });
        var left = chk && chk.data ? Number(chk.data.stock) : NaN;
        if (!(left > MIN_STOCK)) { soldOut[target.id] = true; continue; }
        var resp = await cmccMarkApi(st, session, "task/exchange", { prizeId: target.id });
        if (resp.code === "SUCCESS") {
            exchanged.push(target.name); doneIds[target.id] = true; // 状态回读滞后也不重复兑同一档
            lines.push("兑换成功：" + target.name + "，去 App「我的奖品」核销");
            await cmccSleep(1000);
            continue;
        }
        var reason = { 1: "内部员工不在兑换范围", 2: "今日已抢光", 3: "今日已抢光" }[resp.data] ||
                     ("兑换失败（" + (resp.code || "") + " " + (resp.msg || resp.data || "") + "）");
        lines.push(target.name + " " + reason);
        failed.push(target.name);
        if (Number(resp.data) === 1) break;
        soldOut[target.id] = true; // 本轮不再重试同一档，避免死循环
    }
    if (!exchanged.length && !failed.length) lines.push("本次无可兑档位（AI豆不足/已兑过/已抢光）");
    return "AI豆兑换：" + lines.join("；");
}
// ===== A组移植结束 =====
// ===== B组移植：AI豆苗养成记 / 周末拓展活动 / 周六游戏中心抽奖 / 周六抽奖 / 周日抽奖 =====
// 直接拼进 cmcc-egern.js（export default 之前）即可，依赖宿主已有：
//   $task.fetch / cmccSave / cmccSleep / cmccError / cmccUuid / cmccCookieMap / cmccHeader /
//   cmccPostLogin / cmccMint / cmccEnsureBase / cmccRemainingMs / CMCC_BASE / CMCC_H5_UA
// 约定：每功能 async function cmccFeatX(st, session) 返回结果字符串，内部捕获异常不外抛；
// session 为主签到 mark 会话 {cookie,referer}（可为 null）。拓展活动各入口按上游做法
// 各自换票（Referer 路由），不用 mark 会话直打；换票顺序 jwt -> appToken -> cmccMint 现签，
// 符合 CK 规则（先用存好的、失效才刷新）。jwt 每次换票都会轮换，五个功能必须串行调用，禁止并行。
// 来源：/tmp/yuri/cmcc_extra.py + cmcc_doumi.py（较新，含 2026-11/12 实测修正），
//       /tmp/mli84/cmcc_seed.py（签到防重逻辑）+ cmcc_extra.py（旧口径已被 yuri 修正，见 .md）。

function cmccFeatLeft() {
  try { return typeof cmccRemainingMs === "function" ? cmccRemainingMs() : Infinity; }
  catch (e) { return Infinity; }
}
function cmccFeatMsg(r) {
  if (!r) return "无返回";
  return ((r.code || r.resultCode || "") + " " + (r.msg || r.message || "")).trim() || "无返回";
}
// 北京时间星期：1=周一 ... 7=周日（与 Python isoweekday 一致）
function cmccFeatWeekday() {
  var d = new Date(Date.now() + 8 * 3600 * 1000);
  var w = d.getUTCDay();
  return w === 0 ? 7 : w;
}

// ---------- qwhdhub 通用调用（拓展活动三页共用） ----------
async function cmccFeatApi(st, sess, method, path, body) {
  try {
    var opt = {
      url: path.indexOf("http") === 0 ? path : CMCC_BASE + path,
      method: method,
      headers: {
        "Accept": "*/*",
        "Content-Type": "application/json;charset=UTF-8",
        "Origin": CMCC_BASE,
        "Referer": sess.referer,
        "login-check": "1",
        "x-requested-with": "XMLHttpRequest",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9",
        "User-Agent": st.h5Ua || CMCC_H5_UA,
        "Cookie": sess.cookie
      }
    };
    if (method !== "GET") opt.body = JSON.stringify(body || {});
    var res = await $task.fetch(opt);
    var json = null;
    try { json = JSON.parse(res.body || ""); } catch (e) {}
    if (!json) return { code: "HTTP_" + res.statusCode, msg: "响应非 JSON" };
    var map = cmccCookieMap(cmccHeader(res.headers, "set-cookie"));
    if (map.QWHD_SESSION_TOKEN) {
      var parts = [];
      if (map.qwhd_center_router) parts.push("qwhd_center_router=" + map.qwhd_center_router);
      if (map.yx) parts.push("yx=" + map.yx);
      parts.push("QWHD_SESSION_TOKEN=" + map.QWHD_SESSION_TOKEN);
      sess.cookie = parts.join("; ");
    }
    return json;
  } catch (e) {
    return { code: "__ERR__", msg: cmccError(e) };
  }
}

// ---------- 按活动入口换票（cmccEstablish 的入口参数化版，不动主签到会话缓存） ----------
async function cmccFeatEstablish(st, key, entry) {
  var now = Date.now();
  st.featSessions = st.featSessions || {};
  var cached = st.featSessions[key];
  if (cached && cached.cookie && cached.referer && now - Number(cached.at || 0) < 20 * 60 * 1000) {
    return { cookie: cached.cookie, referer: cached.referer };
  }
  var loginUrl = CMCC_BASE + "/qwhdsso/login?dlwmh=true&actUrl=" + encodeURIComponent(entry);
  var page = await $task.fetch({
    url: loginUrl, method: "GET",
    headers: {
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh-Hans;q=0.9",
      "User-Agent": st.h5Ua || CMCC_H5_UA
    }
  });
  if (page.statusCode < 200 || page.statusCode >= 300) throw new Error("登录页 HTTP " + page.statusCode);
  var html = String(page.body || "");
  var m = /loginPath\s*=\s*['"]([^'"]+)['"]/.exec(html) || /(\/appTokenLogin\?sid=[A-Za-z0-9]+)/.exec(html);
  if (!m) throw new Error("登录页未返回 sid");
  var p = m[1];
  if (p.charAt(0) !== "/") p = "/" + p;
  if (p.indexOf("/qwhdsso/") !== 0) p = "/qwhdsso" + p;
  var lp = { url: CMCC_BASE + p, actUrl: entry, loginUrl: loginUrl };

  var resp = null;
  if (st.jwt) {
    resp = await cmccPostLogin(st, lp, "jwt", st.jwt);
    if (!resp || resp.code !== "SUCCESS") resp = null;
  }
  if (!resp && st.appToken) {
    resp = await cmccPostLogin(st, lp, "token", st.appToken);
    if (!resp || resp.code !== "SUCCESS") resp = null;
  }
  if (!resp) {
    var fresh = await cmccMint(st); // 含 10 分钟节流/风控静默，抛错由调用方报一行
    resp = await cmccPostLogin(st, lp, "token", fresh);
    if (!resp || resp.code !== "SUCCESS") {
      throw new Error("App 登录失败：" + ((resp && resp.code) || "") + " " + ((resp && resp.msg) || ""));
    }
  }
  var data = resp.data || {};
  if (!data.url) throw new Error("登录响应缺少活动页地址");
  if (data.jwt) { st.jwt = String(data.jwt); st.jwtAt = Date.now(); }
  if (!/^https:\/\/wx\.10086\.cn\//.test(String(data.url))) throw new Error("活动页地址异常，已拒绝访问");
  var res = await $task.fetch({
    url: data.url, method: "GET",
    headers: {
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh-Hans;q=0.9",
      "User-Agent": st.h5Ua || CMCC_H5_UA
    }
  });
  if (res.statusCode < 200 || res.statusCode >= 400) throw new Error("活动页 HTTP " + res.statusCode);
  var map = cmccCookieMap(cmccHeader(res.headers, "set-cookie"));
  var tokenName = "";
  Object.keys(map).forEach(function (k) { if (/SESSION_TOKEN$/.test(k)) tokenName = k; });
  if (!tokenName) throw new Error("活动会话未下发 SESSION_TOKEN");
  var parts = [];
  if (map.qwhd_center_router) parts.push("qwhd_center_router=" + map.qwhd_center_router);
  if (map.yx) parts.push("yx=" + map.yx);
  parts.push(tokenName + "=" + map[tokenName]);
  var sess = { cookie: parts.join("; "), referer: data.url };
  st.featSessions[key] = { cookie: sess.cookie, referer: sess.referer, at: Date.now() };
  cmccSave(st);
  return sess;
}

// 拓展活动配置（入口/component 为公开活动配置，非个人凭证；省份渠道不同只改 query）
var CMCC_FEAT_ACTS = {
  saturday: {
    name: "周六游戏中心",
    entry: CMCC_BASE + "/qwhdhub/diy-client/1126086939?A_C_CODE=pXMkQhEmZ7&channelId=P00000119581",
    signDo: ["POST", "/qwhdhub/api/diySaturdayGame/clockIn", {}],
    signQuery: ["POST", "/qwhdhub/api/diySaturdayGame/getClockInStatus", {}],
    signed: function (d) { return !!(d && (d.signed || /已签到/.test(String(d.message || "")))); },
    taskComponent: "50HQAg0-9YaSW4St7MDT",
    // 游戏币 10 币/次，全周可抽（yuri 2026-11-22 实测非周六命中「非周六抽奖奖池」；
    // mli84 旧版 weekday=6+周六12点闸门是误读，不要加回）。余额 31 天周期清零。
    lottery: { component: "50HQAg0-9YaSW4St7MDT", walletKey: "remainGameVal", cost: 10, countKey: "remain", label: "游戏币" }
  },
  video: {
    name: "追剧领福利",
    entry: CMCC_BASE + "/qwhdhub/diy-client/1126082530?A_C_CODE=10hep1ZhkL&channelId=P00000119581",
    signDo: ["GET", "/qwhdhub/api/diyVideoDayRedesign/sign/doSign", null],
    signQuery: ["GET", "/qwhdhub/api/diyVideoDayRedesign/sign/querySignStatus", null],
    signed: function (d) { return !!d && String(d.todaySignFlag) === "1"; },
    taskComponent: "4EC96l0-9btuobajC9Yu",
    videoDay: true,
    // 仅周日开放（服务端 consumeRestrictionType=1）；可用次数在 winRemain，remain 恒为 0。
    lottery: { component: "4EC96l0-9btuobajC9Yu", walletKey: "winRemain", cost: 1, countKey: null, weekday: 7, label: "追剧领福利" }
  },
  game666: {
    name: "全民掼蛋挑战赛",
    entry: CMCC_BASE + "/qwhdhub/diy-client/1126090514?A_C_CODE=aEvxYYAV3C&channelId=P00000119581",
    signDo: null, signQuery: null, signed: null,
    taskComponent: "7M6vIq0-TFMj5T-ZGjks",
    lottery: { component: "7M6vIq0-TFMj5T-ZGjks", walletKey: "winRemain", cost: 1, countKey: null, label: "掼蛋次数" }
  }
};

// 代币任务：UNDO 逐个 finish 即发币，复查清单确认（消失也算完成）
async function cmccFeatDiyTasks(st, sess, component) {
  var resp = await cmccFeatApi(st, sess, "GET", "/qwhdhub/diyTask/list/" + component, null);
  var tasks = Array.isArray(resp.data) ? resp.data : [];
  if (!tasks.length && resp.code !== "SUCCESS") return "代币任务清单获取失败：" + cmccFeatMsg(resp);
  var todo = tasks.filter(function (t) { return t && t.taskStage === "UNDO"; });
  if (!todo.length) return "代币任务 " + tasks.length + " 个，待办 0 个";
  var done = 0;
  for (var i = 0; i < todo.length; i++) {
    if (cmccFeatLeft() < 4000) return "代币任务待办 " + todo.length + " 个，完成 " + done + " 个（任务时限，剩余留待下次）";
    var tid = todo[i].taskId;
    if (!tid) continue;
    await cmccFeatApi(st, sess, "POST", "/qwhdhub/diyTask/finish/" + encodeURIComponent(String(tid)), {});
    var chk = await cmccFeatApi(st, sess, "GET", "/qwhdhub/diyTask/list/" + component, null);
    var cur = null;
    (Array.isArray(chk.data) ? chk.data : []).forEach(function (x) { if (x && x.taskId === tid) cur = x; });
    if (!cur || cur.taskStage === "DONE") done++;
    await cmccSleep(Math.min(1500, Math.max(0, cmccFeatLeft() - 3000)));
  }
  return "代币任务待办 " + todo.length + " 个，完成 " + done + " 个";
}

// 抽奖消耗：先只读预检余额 -> 窗口内才真扣；未中奖继续抽完（照样扣币/次数）
async function cmccFeatLottery(st, sess, cfg, actKey) {
  var rem = await cmccFeatApi(st, sess, "POST", "/qwhdhub/diyLottery/period/remain/" + cfg.component, {});
  if (rem.code !== "SUCCESS" && actKey) {
    // 会话可能已失效：清缓存重新换票重试一次
    try { if (st.featSessions) delete st.featSessions[actKey]; cmccSave(st);
      sess = await cmccFeatEstablish(st, actKey, CMCC_FEAT_ACTS[actKey].entry);
      rem = await cmccFeatApi(st, sess, "POST", "/qwhdhub/diyLottery/period/remain/" + cfg.component, {});
    } catch (e) {}
  }
  if (rem.code !== "SUCCESS") return "抽奖[" + cfg.label + "] 余额查询失败：" + cmccFeatMsg(rem) + "（下次自动重试）";
  var d = rem.data || {};
  var wallet = Number(d[cfg.walletKey] || 0);
  var n = Math.floor(wallet / cfg.cost);
  if (cfg.countKey && d[cfg.countKey] != null) n = Math.min(n, Number(d[cfg.countKey]) || 0);
  var head = "抽奖[" + cfg.label + "] 余额 " + wallet + "（" + cfg.cost + "/次）→ 可抽 " + n + " 次";
  if (n <= 0) return head;
  if (cfg.weekday && cmccFeatWeekday() !== cfg.weekday) {
    return head + "；未到窗口（周" + (cfg.weekday === 7 ? "日" : cfg.weekday) + "），本次不消耗";
  }
  var prizes = [];
  for (var i = 0; i < n; i++) {
    if (cmccFeatLeft() < 4000) { prizes.push("剩余留待下次（任务时限）"); break; }
    var r = await cmccFeatApi(st, sess, "GET", "/qwhdhub/diyLottery/lotterySafely/" + cfg.component, null);
    var code = String(r.code || "");
    var won = code === "SUCCESS" && Array.isArray(r.data) ? r.data[0] : null;
    if (code === "NO_WON" || (!won && /未中奖/.test(String(r.msg || "")))) { prizes.push("未中奖"); continue; }
    if (!won) { prizes.push("失败(" + cmccFeatMsg(r) + ")"); break; }
    prizes.push(String(won.prizeName || "?"));
    await cmccSleep(Math.min(1500, Math.max(0, cmccFeatLeft() - 3000)));
  }
  return head + "，已抽 " + prizes.length + " 次：" + prizes.join(" / ");
}

// ---------- 追剧「看精彩视频」任务（cmlive 视频站，+1 抽奖机会/个，周日 2 个） ----------
var CMCC_CMLIVE = "https://v.cmcc-cs.cn/cmlive/api";
var CMCC_VIDEO_REFERER = "https://v.cmcc-cs.cn/cmlive/live/feed?id=102518&cmliveChannelId=203&belongChannelId=203&secondChannel=spr&openSelfResearch=1&tagId=157&jtCode=1";

async function cmccFeatCmlive(st, method, path, jwt, referer, body) {
  try {
    var opt = {
      url: CMCC_CMLIVE + path, method: method,
      headers: {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json;charset=UTF-8",
        "Origin": "https://v.cmcc-cs.cn",
        "Referer": referer,
        "x-requested-with": "XMLHttpRequest",
        "Accept-Language": "zh-CN,zh-Hans;q=0.9",
        "User-Agent": st.h5Ua || CMCC_H5_UA
      }
    };
    if (jwt) opt.headers["Authorization"] = jwt;
    if (method !== "GET") opt.body = JSON.stringify(body || {});
    var res = await $task.fetch(opt);
    var json = null;
    try { json = JSON.parse(res.body || ""); } catch (e) {}
    return json || { rtnCode: "HTTP_" + res.statusCode, rtnMsg: "响应非 JSON" };
  } catch (e) {
    return { rtnCode: "__ERR__", rtnMsg: cmccError(e) };
  }
}

async function cmccFeatVideoDay(st, sess) {
  var r = await cmccFeatApi(st, sess, "GET", "/qwhdhub/api/diyVideoDayRedesign/task/queryDiyVideoTask", null);
  if (r.code !== "SUCCESS") return "视频任务清单获取失败：" + cmccFeatMsg(r);
  function pick(data) {
    var todo = ((data && data.undoTodayTaskList) || []).filter(function (t) {
      return t && t.taskStage === "UNDO" && Number(t.todayRemain || 0) > 0 && Number(t.earnOpportunity || 0) > 0;
    });
    var video = todo.filter(function (t) {
      return /视频/.test(String(t.name || "") + String(t.description || "")) || /cmlive/.test(String(t.url || ""));
    });
    return video.length ? video : (todo.length === 1 ? todo : []);
  }
  if (!pick(r.data || {}).length) return "视频任务今日已完成（或已到上限）";
  // QWHD 会话 -> YDRZ 票据（sourceId 017027 为 App 原生值，001191 会被拒）-> 视频站 JWT
  var y = await cmccFeatApi(st, sess, "GET", "/qwhdhub/user/getYDRZToken?targetSourceId=017027", null);
  var ydrz = (y && typeof y.data === "string") ? y.data : "";
  if (!ydrz) return "视频任务失败：YDRZ 取票为空（" + cmccFeatMsg(y) + "）";
  var login = await cmccFeatCmlive(st, "POST", "/user/auth/cmpassLoginByCmToken", "", CMCC_VIDEO_REFERER, { cmpassToken: ydrz });
  var jwt = typeof login.object === "string" ? login.object : "";
  if (String(login.rtnCode) !== "0" || !jwt) return "视频任务失败：视频站登录被拒（" + (login.rtnCode || "") + " " + (login.rtnMsg || "") + "）";

  var results = [], okCount = 0;
  for (var round = 0; round < 5; round++) { // 周日最多 2 个，留余量防异常循环
    if (cmccFeatLeft() < 5000) { results.push("剩余留待下次（任务时限）"); break; }
    var lr = await cmccFeatApi(st, sess, "GET", "/qwhdhub/api/diyVideoDayRedesign/task/queryDiyVideoTask", null);
    if (lr.code !== "SUCCESS") { results.push("清单刷新失败：" + cmccFeatMsg(lr)); break; }
    var tasks = pick(lr.data || {});
    if (!tasks.length) break;
    var t = tasks[0];
    var name = t.name || "看精彩视频";
    var jt = String(t.param || "");
    if (jt.indexOf("QWHD_") !== 0 && t.taskId) jt = "QWHD_" + t.taskId;
    if (!jt) { results.push("✗ " + name + " 缺少 jtToken"); break; }
    // 登记浏览入口（失败不阻断）；只访问 wx.10086.cn 域内地址
    var turl = String(t.url || "");
    if (turl) {
      var target = turl.charAt(0) === "/" ? CMCC_BASE + turl : turl;
      if (/^https:\/\/wx\.10086\.cn\//.test(target)) {
        try { await $task.fetch({ url: target, method: "GET", headers: { "Referer": sess.referer, "Cookie": sess.cookie, "User-Agent": st.h5Ua || CMCC_H5_UA } }); } catch (e) {}
      }
    }
    var ref = CMCC_VIDEO_REFERER + "&jtToken=" + jt;
    var info = await cmccFeatCmlive(st, "GET", "/advert/lottery/getFiveMinuteTaskInfo?token=" + encodeURIComponent(jt), jwt, ref, null);
    var obj = info.object || {}, d = obj.data || {};
    if (String(info.rtnCode) !== "0" || obj.code !== "SUCCESS" || !d || !Object.keys(d).length) {
      results.push("✗ " + name + " 领取失败：" + (info.rtnCode || "") + " " + (obj.msg || info.rtnMsg || ""));
      break;
    }
    if (String(d.status) === "0") { results.push("✓ " + name + " 已完成"); okCount++; continue; }
    if (String(d.status) !== "1" || !d.cToken) { results.push("✗ " + name + " 状态异常（status=" + (d.status || "空") + "）"); break; }
    // 实测无需等 300 秒倒计时，直接上报完成
    var fin = await cmccFeatCmlive(st, "GET", "/advert/lottery/fiveMinuteTaskFinish?token=" + encodeURIComponent(String(d.cToken)), jwt, ref, null);
    var fobj = fin.object || {};
    if (String(fin.rtnCode) !== "0" || !fobj.data) {
      results.push("✗ " + name + " 上报失败：" + (fin.rtnCode || "") + " " + (fobj.msg || fin.rtnMsg || ""));
      break;
    }
    results.push("✓ " + name + " 完成（+1 次抽奖机会）");
    okCount++;
    await cmccSleep(Math.min(1000, Math.max(0, cmccFeatLeft() - 3000)));
  }
  return "视频任务完成 " + okCount + " 次：" + (results.join("；") || "今日已完成（或已到上限）");
}

// 单个拓展活动全流程：换票 -> 打卡 -> 代币任务 -> (视频任务) -> 抽奖
async function cmccFeatRunAct(st, key, opts) {
  opts = opts || {};
  var act = CMCC_FEAT_ACTS[key];
  var sess = await cmccFeatEstablish(st, key, act.entry);
  var lines = [];
  if (opts.sign !== false && act.signDo) {
    var q = await cmccFeatApi(st, sess, act.signQuery[0], act.signQuery[1], act.signQuery[2]);
    if (act.signed(q.data || {})) lines.push(act.name + "：今日已打卡");
    else {
      var r = await cmccFeatApi(st, sess, act.signDo[0], act.signDo[1], act.signDo[2]);
      var ok = r.code === "SUCCESS" || /已签/.test(String(r.msg || ""));
      if (r.code === "NO_WON" || /未中奖/.test(String(r.msg || ""))) lines.push(act.name + "：今日已打卡（抽奖未中奖，不算失败）");
      else lines.push(act.name + "：打卡" + (ok ? "成功" : "失败 " + cmccFeatMsg(r)));
    }
  }
  if (opts.tasks !== false && act.taskComponent) {
    lines.push(act.name + " " + await cmccFeatDiyTasks(st, sess, act.taskComponent));
  }
  if (opts.video !== false && act.videoDay) {
    lines.push(act.name + " " + await cmccFeatVideoDay(st, sess));
  }
  if (opts.lottery !== false && act.lottery) {
    lines.push(act.name + " " + await cmccFeatLottery(st, sess, act.lottery, key));
  }
  return lines.join("；");
}

// ---------- 功能 2：周末拓展活动（--games 三合一：周六游戏中心/追剧领福利/全民掼蛋） ----------
async function cmccFeatWeekend(st, session) {
  var lines = [];
  var keys = ["saturday", "video", "game666"];
  for (var i = 0; i < keys.length; i++) {
    if (cmccFeatLeft() < 6000) { lines.push("剩余活动留待下次（任务时限）"); break; }
    try { lines.push(await cmccFeatRunAct(st, keys[i], {})); }
    catch (e) { lines.push(CMCC_FEAT_ACTS[keys[i]].name + "：失败 " + cmccError(e)); }
  }
  return "周末拓展活动：" + lines.join(" | ");
}

// ---------- 功能 3：周六游戏中心抽奖（只抽游戏币，不打卡不做任务） ----------
async function cmccFeatSaturdayGameLottery(st, session) {
  try {
    var act = CMCC_FEAT_ACTS.saturday;
    var sess = await cmccFeatEstablish(st, "saturday", act.entry);
    return "周六游戏中心" + await cmccFeatLottery(st, sess, act.lottery, "saturday");
  } catch (e) { return "周六游戏中心抽奖失败：" + cmccError(e); }
}

// ---------- 功能 4：周六抽奖（周六游戏中心全流程：打卡+代币任务攒币后抽奖） ----------
// 与功能 3 同一奖池：3 是只抽、4 是先攒后抽；同轮连跑不会重复扣（余额为 0 时无事可做）。
// 若截图里「周六抽奖」实际指掼蛋奖池，把下面 "saturday" 换成 "game666" 即可。
async function cmccFeatSaturdayLottery(st, session) {
  try { return "周六抽奖：" + await cmccFeatRunAct(st, "saturday", {}); }
  catch (e) { return "周六抽奖失败：" + cmccError(e); }
}

// ---------- 功能 5：周日抽奖（追剧领福利：打卡+视频任务攒次数，周日才消耗抽奖） ----------
async function cmccFeatSundayLottery(st, session) {
  try { return "周日抽奖：" + await cmccFeatRunAct(st, "video", {}); }
  catch (e) { return "周日抽奖失败：" + cmccError(e); }
}

// ---------- 功能 1：AI豆苗养成记（移动爱购，coc3 域，与 qwhdhub 两套会话） ----------
// 鉴权：请求头 phone = userLoginV2 用大网 SSO ticket 现签的短效 token；
// ticket 取 st.coc3Ticket（若抓到整串 Cookie）否则 st.appToken，失效才 cmccMint 现签重试一次。
// 渠道两套（yuri 2026-11-28 抓包）：活动/签到/分享 P00000050508，任务上报 P00000153856；
// mli84 旧值 P00000011939/P00000008211_ 未采用，可用 st.seedChannel/st.seedTaskChannel 覆盖。
var CMCC_SEED_BASE = "https://dev.coc.10086.cn/coc3/coc3-market-activity";
var CMCC_SEED_PAGE = "https://dev.coc.10086.cn/coc3/canvas/rightsmarket-h5-canvas/online/2026dmycj?pageRecorded=true";

async function cmccFeatSeedApi(st, token, path, body) {
  try {
    var res = await $task.fetch({
      url: CMCC_SEED_BASE + path, method: "POST",
      headers: {
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json;charset=utf-8",
        "Origin": "https://dev.coc.10086.cn",
        "Referer": CMCC_SEED_PAGE,
        "Accept-Language": "zh-CN,zh-Hans;q=0.9",
        "User-Agent": st.h5Ua || CMCC_H5_UA,
        "phone": token
      },
      body: JSON.stringify(body || {})
    });
    var json = null;
    try { json = JSON.parse(res.body || ""); } catch (e) {}
    return json || { resultCode: "HTTP_" + res.statusCode, msg: "响应非 JSON" };
  } catch (e) {
    return { resultCode: "__ERR__", msg: cmccError(e) };
  }
}

async function cmccFeatSeedLogin(st, ticket) {
  var res = await $task.fetch({
    url: "https://dev.coc.10086.cn/coc3/gr/login/ssoRights/userLoginV2", method: "POST",
    headers: {
      "Accept": "application/json, text/plain, */*",
      "Content-Type": "application/json;charset=utf-8",
      "Origin": "https://dev.coc.10086.cn",
      "Referer": CMCC_SEED_PAGE,
      "Accept-Language": "zh-CN,zh-Hans;q=0.9",
      "User-Agent": st.h5Ua || CMCC_H5_UA
    },
    body: JSON.stringify({
      ticket: ticket, ticketType: 11, businessType: "RIGHTS_MARKET",
      wxoaType: "", m1: "", m2: "", s1: "", s2: "", from: "", jsid: ticket
    })
  });
  var json = null;
  try { json = JSON.parse(res.body || ""); } catch (e) {}
  var token = json && json.data && json.data.token ? String(json.data.token) : "";
  return token;
}

async function cmccFeatSeed(st, session) {
  try {
    var ACTIVITY_ID = 17692, SIGN_TASK_ID = 3115, PAGE_KEY = "2026dmycj";
    var chAct = st.seedChannel || "P00000050508";
    var chTask = st.seedTaskChannel || "P00000153856";
    var ticket = String(st.coc3Ticket || st.appToken || "");
    var token = ticket ? await cmccFeatSeedLogin(st, ticket) : "";
    if (!token) {
      // 存好的票据失效才现签（CK 规则）；cmccMint 自带节流/风控静默
      var fresh = await cmccMint(st);
      ticket = fresh;
      token = await cmccFeatSeedLogin(st, ticket);
      if (!token) return "AI豆苗养成记失败：coc3 换 token 未成功（票据失效，请冷启动中国移动 App 一次后重试）";
    }
    function api(path, body) { return cmccFeatSeedApi(st, token, path, body); }
    function ok(r) { return r && String(r.resultCode != null ? r.resultCode : r.code) === "0"; }
    async function growth() {
      var r = await api("/api/activity/slgCredits/queryGrowthValue", { activityId: ACTIVITY_ID });
      return ok(r) && r.data ? r.data.growthValue : null;
    }
    async function home() {
      var r = await api("/api/activity/slgCredits/getSlgCreditsHomePage", { activityId: ACTIVITY_ID });
      return ok(r) && r.data ? r.data : {};
    }

    var before = await growth();
    var h = await home();
    var taskListId = h.slgTaskListId || 55;
    var lines = [];

    // 每日签到 +10 阳光值：本地记录 + accumulateCount 双重防重（mli84 逻辑）
    var info = await api("/cmpp-manage/task/getTaskSignInfo", { taskId: SIGN_TASK_ID, needQyCredits: 1, needLimit: 0 });
    if (!ok(info)) {
      lines.push("签到信息获取失败：" + cmccFeatMsg(info));
    } else {
      var count = Number((info.data || {}).accumulateCount || 0);
      var d = new Date(Date.now() + 8 * 3600 * 1000);
      var today = d.getUTCFullYear() + "-" + cmccPad(d.getUTCMonth() + 1) + "-" + cmccPad(d.getUTCDate());
      if (st.seedLastSignDate === today) {
        lines.push("今日已签到（本地记录）");
      } else if (st.seedLastSignCount != null && count > Number(st.seedLastSignCount)) {
        st.seedLastSignDate = today; st.seedLastSignCount = count; cmccSave(st);
        lines.push("今日已签到（签到天数已增加）");
      } else if (st.seedLastSignCount == null && count > 0) {
        // 首次运行已有签到记录：保守认为今天已签（可能 App 手动签的），不重复签
        st.seedLastSignDate = today; st.seedLastSignCount = count; cmccSave(st);
        lines.push("检测到已有签到记录，今日不重复签到");
      } else {
        var jm = /JSESSIONID=([^;]+)/.exec(ticket);
        var sign = await api("/cmpp-manage/task/accumulateSign", {
          taskId: SIGN_TASK_ID, channelCode: chAct, needLimit: 0,
          wtAc: chAct + "_", wtAcId: jm ? jm[1] : cmccUuid()
        });
        var awards = ok(sign) && Array.isArray(sign.data) ? sign.data : null;
        if (awards && awards.length) {
          st.seedLastSignDate = today; st.seedLastSignCount = count + 1; cmccSave(st);
          lines.push("签到成功：" + awards.map(function (a) { return a.awardName || "奖励"; }).join("、"));
        } else if (/已签|重复/.test(String(sign.msg || "")) || [500, 502].indexOf(Number(sign.resultCode)) >= 0) {
          st.seedLastSignDate = today; st.seedLastSignCount = count; cmccSave(st);
          lines.push("今日已签到（" + (sign.msg || sign.resultCode) + "）");
        } else {
          lines.push("签到失败：" + cmccFeatMsg(sign));
        }
      }
    }

    // 浏览/分享任务上报；订购/关注/助力/消费等真实操作类跳过（yuri 口径，比 mli84 保守）
    var SKIP = { 3: "订购/办理", 4: "领福袋/福利社", 5: "关注公众号/微博", 6: "好友助力", 15: "AI豆订购", 16: "消费满额" };
    var tl = await api("/cmpp-manage/task/getGrowthTaskList", { taskListId: taskListId });
    if (!ok(tl) || !Array.isArray(tl.data)) {
      lines.push("任务清单获取失败：" + cmccFeatMsg(tl));
    } else {
      var done = 0, skipped = 0, accepted = [];
      for (var i = 0; i < tl.data.length; i++) {
        var t = tl.data[i] || {};
        if (t.isFinish === 1) continue;
        var tt = Number(t.taskType || 0);
        if (SKIP[tt] || (tt !== 1 && tt !== 2) || !t.taskId) { skipped++; continue; }
        if (cmccFeatLeft() < 4000) { lines.push("剩余任务留待下次（任务时限）"); break; }
        var slugM = /\/online\/([^/?#]+)/.exec(String(t.unfinishRedirectUrl || ""));
        var slug = slugM ? slugM[1] : PAGE_KEY;
        var resp = tt === 2
          ? await api("/cmpp-manage/task/share", { channelCode: chAct, visitUrl: PAGE_KEY, taskId: t.taskId })
          : await api("/cmpp-manage/task/visit", { channelCode: chTask, visitUrl: slug, taskId: t.taskId });
        if (resp && typeof resp.data === "string" && /频繁/.test(resp.data)) {
          await cmccSleep(Math.min(5000, Math.max(0, cmccFeatLeft() - 3000)));
          resp = tt === 2
            ? await api("/cmpp-manage/task/share", { channelCode: chAct, visitUrl: PAGE_KEY, taskId: t.taskId })
            : await api("/cmpp-manage/task/visit", { channelCode: chTask, visitUrl: slug, taskId: t.taskId });
        }
        var title = t.taskMainTitle || t.taskName || ("任务" + t.taskId);
        if (ok(resp) && (resp.data == null || resp.data === true)) {
          done++; accepted.push(t.taskId);
          lines.push("✓ " + title + " 已上报");
        } else {
          lines.push("✗ " + title + "：" + (typeof resp.data === "string" ? resp.data : cmccFeatMsg(resp)));
        }
        await cmccSleep(Math.min(1200, Math.max(0, cmccFeatLeft() - 3000)));
      }
      lines.push("任务完成 " + done + " 个，跳过 " + skipped + " 个（付费/真实操作类）");
      if (accepted.length && cmccFeatLeft() > 6000) {
        await cmccSleep(2000);
        var chk = await api("/cmpp-manage/task/getGrowthTaskList", { taskListId: taskListId });
        if (ok(chk) && Array.isArray(chk.data)) {
          var still = chk.data.filter(function (x) { return accepted.indexOf(x.taskId) >= 0 && x.isFinish !== 1; });
          if (still.length) lines.push("复查：" + still.length + " 个任务状态待刷新");
        }
      }
    }

    // 领取阳光值气泡（签到/任务都只进待领列表，必须领取才到手）
    h = await home();
    var records = Array.isArray(h.unreceivedCreditsVOList) ? h.unreceivedCreditsVOList : [];
    var got = 0, gotNum = 0;
    for (var j = 0; j < records.length; j++) {
      if (cmccFeatLeft() < 4000) { lines.push("剩余待领阳光值留待下次（任务时限）"); break; }
      var rec = records[j] || {};
      if (!rec.recordId) continue;
      var cr = await api("/api/activity/slgCredits/getGrowthBubble", {
        activityId: ACTIVITY_ID, creditsRecordId: rec.recordId, referer: PAGE_KEY, channelNo: chAct
      });
      if (ok(cr)) { got++; gotNum += Number(rec.showNum || 0); lines.push("✓ 领取 " + (rec.showName || "阳光值") + " +" + (rec.showNum || "")); }
      else lines.push("✗ 领取 " + (rec.showName || rec.recordId) + " 失败：" + cmccFeatMsg(cr));
      await cmccSleep(Math.min(800, Math.max(0, cmccFeatLeft() - 3000)));
    }
    if (!records.length) lines.push("待领阳光值：无");

    var after = await growth();
    lines.push("阳光值 " + (before == null ? "?" : before) + " → " + (after == null ? "?" : after) +
      (got ? "（本次领取 " + got + " 条 +" + gotNum + "）" : ""));
    return "AI豆苗养成记：" + lines.join("；");
  } catch (e) {
    return "AI豆苗养成记失败：" + cmccError(e);
  }
}
// 中国移动模块 C 组功能移植（可拼入 cmcc-egern.js，放在 cmccTask 之前即可）
// 功能：AI豆任务 / 天天大转盘 / 灵犀口令抢券 / 灵犀福利官 / 福利中心活动(领券中心)
// 约定：每功能 async function cmccFeatX(st, session, opts) 返回结果字符串，永不抛异常；
//   st      = 现有脚本 cmccLoad() 的状态对象（appToken/jwt/h5Cookie/base/phone/tpl…）
//   session = cmccStoredSession(st)/cmccEstablish() 的 {cookie, referer}（QWHD 会话）
//   opts    = 可选覆盖项（见各函数注释），不传走默认
// 依赖现有脚本已有的：$task.fetch、cmccSleep、cmccSave、cmccError、cmccRemainingMs、
//   CMCC_BASE、CMCC_H5_UA、CM_AES、cmB64Enc/cmB64Dec、cmUtf8Enc/cmUtf8Dec、cmccBytes、
//   cmccCookieMap、cmccStatePhone、cmccUuid（缺失时本文件有兜底的除外）。
// 来源：/tmp/yuri（yuriyoung997/cmcc-auto-signin）cmcc_extra.py / cmcc_luck.py /
//   cmcc_lingxi.py / cmcc_voucher.py；/tmp/mli84（mli84/cmcc-auto-checkin）
//   cmcc_extra.py 的 AI豆阶梯逻辑；bbcyz/lingxi-workspace 的灵犀聊天 TextInput 形态。
// 注意：本文件未经真机验证，接口形态照上游抓包实证移植；拼入后先手动跑一轮看通知。

// ---------------------------------------------------------------- 通用小工具

function cmccCError(e) {
  try { return cmccError(e); } catch (_) { return String((e && e.message) || e || "未知错误"); }
}
function cmccCSleep(ms) {
  if (typeof cmccSleep === "function") return cmccSleep(ms);
  return new Promise(function (r) { setTimeout(r, ms); });
}
function cmccCRemaining() {
  try { return typeof cmccRemainingMs === "function" ? cmccRemainingMs() : Infinity; }
  catch (e) { return Infinity; }
}
// 整轮时限快到就停手：留 4 秒给主签到收尾/发通知
function cmccCTimeUp() { return cmccCRemaining() < 4000; }
function cmccCUA(st) { return (st && st.h5Ua) || (typeof CMCC_H5_UA !== "undefined" ? CMCC_H5_UA : "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148/wkwebview leadeon/12.5.9/CMCCIT"); }
function cmccCBase() { return typeof CMCC_BASE !== "undefined" ? CMCC_BASE : "https://wx.10086.cn"; }

// 统一 HTTP：走现有 $task.fetch（自带单请求 15 秒 race 与总时限预算），永不抛
async function cmccCHttp(method, url, headers, body) {
  try {
    var res = await $task.fetch({ url: url, method: method, headers: headers || {}, body: body });
    var json = null;
    try { json = JSON.parse(res.body || ""); } catch (e) {}
    return { ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, headers: res.headers || {}, body: res.body || "", json: json };
  } catch (e) {
    return { ok: false, status: 0, headers: {}, body: "", json: null, error: cmccCError(e) };
  }
}
// wx.10086.cn 活动 API（qwhdhub / hlwyxhdhub 共用 QWHD 会话 Cookie，上游实测）
async function cmccCWxApi(st, session, method, path, body, refererOverride) {
  var headers = {
    "Accept": "*/*",
    "Content-Type": "application/json;charset=UTF-8",
    "Origin": cmccCBase(),
    "Referer": refererOverride || (session && session.referer) || (cmccCBase() + "/"),
    "login-check": "1",
    "x-requested-with": "XMLHttpRequest",
    "Accept-Language": "zh-CN,zh-Hans;q=0.9",
    "User-Agent": cmccCUA(st),
    "Cookie": (session && session.cookie) || ""
  };
  var r = await cmccCHttp(method, cmccCBase() + path, headers, method === "GET" ? undefined : JSON.stringify(body || {}));
  if (r.json) return r.json;
  return { code: r.error ? "__ERR__" : ("HTTP_" + r.status), msg: r.error || "响应非 JSON" };
}
function cmccCCookieVal(cookieStr, name) {
  var m = new RegExp("(?:^|;\\s*)" + name + "=([^;]+)").exec(String(cookieStr || ""));
  return m ? m[1].trim() : "";
}
// 从 st 里找 UID / ticketID：完整 appToken（appTokenLogin 请求体 token）里才有；
// cmccMint 刷新后 st.appToken 只剩 JSESSIONID 一段，UID 会丢——拼入时建议捕获侧
// 把 UID/ticketID 单独存 st.uid / st.ticketId，且 mint 不要覆盖（见 .md 说明）。
function cmccCAppIds(st) {
  var tok = String((st && st.appToken) || "");
  return {
    jsessionid: cmccCCookieVal(tok, "JSESSIONID"),
    uid: String((st && (st.uid || st.lingxiUid || st.voucherUid)) || "") || cmccCCookieVal(tok, "UID"),
    ticketId: String((st && st.ticketId) || "") || cmccCCookieVal(tok, "ticketID")
  };
}
function cmccCPhone(st) {
  try { if (typeof cmccStatePhone === "function") { var p = cmccStatePhone(st); if (p) return p; } } catch (e) {}
  return String((st && st.phone) || "");
}
// 北京时间部件（Egern 在手机上跑本来就是北京时间，这里按 UTC+8 算不依赖设备时区）
function cmccCBeijing() {
  var d = new Date(Date.now() + 8 * 3600 * 1000);
  return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes(), weekday: d.getUTCDay() }; // weekday: 0=周日
}
function cmccCSave(st) { try { if (typeof cmccSave === "function") cmccSave(st); } catch (e) {} }
// 只允许 https 公网目标页到访（jumpUrl 是服务端下发的，防被带去打内网）
function cmccCSafeVisitUrl(u) {
  if (!/^https:\/\//i.test(u || "")) return false;
  var host = (/^https:\/\/([^\/:?#]+)/i.exec(u) || [])[1] || "";
  if (!host || /^(localhost|.*\.local)$/i.test(host)) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    var p = host.split(".").map(Number);
    if (p[0] === 10 || p[0] === 127 || p[0] === 0 || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) || (p[0] === 192 && p[1] === 168) || (p[0] === 169 && p[1] === 254)) return false;
  }
  return true;
}

// ---------------------------------------------------------------- 1. AI豆任务
// 签到页 AI豆任务（mark/task 体系，与主签到同一 QWHD 会话）：
//   taskList → taskInfo →（握手型：taskToken 去 cmlive/hlwyxhdhub 握手）
//   或 finishTask 阶梯（直接上报→到访目标页换 Referer 重试→等 scanTime 重试
//   →提示特殊处理走握手）→ getTaskAward 领豆。status=1 的遗留先补领；
//   外部合作区（合作方回调记账）与公众号关注类不做。opts: {dryRun}
async function cmccFeatAiBeans(st, session, opts) {
  opts = opts || {};
  try {
    if (!session || !session.cookie) return "AI豆任务：无活动会话，跳过";
    var tl = await cmccCWxApi(st, session, "POST", "/qwhdhub/api/mark/task/taskList", {});
    if (!tl || tl.code !== "SUCCESS") return "AI豆任务：清单获取失败 " + ((tl && (tl.code + " " + (tl.msg || ""))) || "");
    var tasks = (tl.data && tl.data.tasks) || [];
    var ext = tasks.filter(function (t) { return t.status === 0 && t.taskClasifiName === "外部合作区"; });
    var todo = tasks.filter(function (t) { return t.status === 0 && t.taskClasifiName !== "外部合作区"; });
    var pending = tasks.filter(function (t) { return t.status === 1; });
    if (opts.dryRun) return "AI豆任务 " + tasks.length + " 个，待办 " + todo.length + " 个，待补领 " + pending.length + " 个（外部合作区 " + ext.length + " 个不做）";
    var got = 0, beans = 0, skipped = 0, stopped = false, skipWhy = [];
    async function award(tid) {
      var aw = await cmccCWxApi(st, session, "POST", "/qwhdhub/api/mark/task/getTaskAward", { taskId: tid });
      if (aw && aw.code === "SUCCESS") { got++; beans += Number((aw.data && aw.data.awardNum) || 0) || 0; return true; }
      return false;
    }
    for (var i = 0; i < pending.length; i++) {
      if (cmccCTimeUp()) { stopped = true; break; }
      if (pending[i].taskId) await award(String(pending[i].taskId));
      await cmccCSleep(300);
    }
    for (var j = 0; j < todo.length; j++) {
      if (cmccCTimeUp()) { stopped = true; skipped += todo.length - j; break; }
      var t = todo[j], tid = String(t.taskId || "");
      if (!tid) { skipped++; continue; }
      var ju = String(t.jumpUrl || "");
      var info = await cmccCWxApi(st, session, "POST", "/qwhdhub/api/mark/task/taskInfo", { taskId: tid });
      var d = (info && info.data) || {};
      var taskType = String(d.taskType || ""), scan = Math.min(Number(d.scanTime || 0) || 0, 15);
      var ttoken = String(d.taskToken || "");
      var done = false, r = null;
      // 握手型：taskInfo 下发 taskToken（视频/直播/活动页），握手即完成，不调 finishTask
      if (ttoken && (/cmlive|v\.cmcc-cs\.cn/.test(ju) || /hlwyxhdhub/.test(ju) || !ju)) {
        done = await cmccCAiHandshake(st, session, ju, ttoken, scan);
      }
      if (!done) {
        r = await cmccCWxApi(st, session, "POST", "/qwhdhub/api/mark/task/finishTask", { taskId: tid, taskType: taskType });
        if (r && r.code !== "SUCCESS" && /公众号/.test(String(r.msg || ""))) { skipped++; skipWhy.push((t.taskName||t.name||tid)+":公众号关注类不做"); await cmccCSleep(300); continue; }
        if (r && r.code !== "SUCCESS" && cmccCSafeVisitUrl(ju)) {
          // 到访目标页（wx 域带会话 Cookie 登记 PV）后换目标页 Referer 重试
          var vh = { "Accept": "text/html,*/*", "Accept-Language": "zh-CN,zh-Hans;q=0.9", "User-Agent": cmccCUA(st), "Referer": session.referer || "" };
          if (/^https:\/\/wx\.10086\.cn\//.test(ju)) vh.Cookie = session.cookie;
          await cmccCHttp("GET", ju, vh);
          r = await cmccCWxApi(st, session, "POST", "/qwhdhub/api/mark/task/finishTask", { taskId: tid, taskType: taskType }, ju);
          if (r && r.code !== "SUCCESS" && scan && !cmccCTimeUp()) {
            await cmccCSleep((scan + 1) * 1000);
            r = await cmccCWxApi(st, session, "POST", "/qwhdhub/api/mark/task/finishTask", { taskId: tid, taskType: taskType }, ju);
          }
        }
        if (r && r.code !== "SUCCESS") {
          // 不只特殊处理才握手：有taskToken就握手兜底一次
          var m = /taskToken=([^&]+)/.exec(ju);
          var tk = ttoken || (m ? decodeURIComponent(m[1]) : "");
          if (tk && await cmccCAiHandshake(st, session, ju, tk, scan)) done = true;
        }
      }
      if (done || (r && r.code === "SUCCESS")) { if (!(await award(tid))) { skipped++; skipWhy.push((t.taskName||t.name||tid)+":完成但领豆失败"); } }
      else { skipped++; skipWhy.push((t.taskName||t.name||tid)+":"+((r&&((r.code||"")+" "+(r.msg||"")))||"上报失败")); }
      await cmccCSleep(400);
    }
    return "AI豆任务待办 " + todo.length + " 个，完成 " + got + " 个" + (beans ? "（+" + beans + " 豆）" : "") +
      "，跳过 " + skipped + " 个" + (skipWhy.length ? "（" + skipWhy.join("；") + "）" : "") + "，外部合作区 " + ext.length + " 个未做" + (stopped ? "（时限到，剩余下次再做）" : "");
  } catch (e) { return "AI豆任务失败：" + cmccCError(e); }
}
// AI豆握手：cmlive 视频站走 advert/signIn，其余走 hlwyxhdhub open/_pub；
// 先立即 openFinish，失败换新 cToken 等 scanTime 再试（上游实测可直接完成）。
async function cmccCAiHandshake(st, session, ju, token, scan) {
  if (!token) return false;
  try {
    if (/cmlive|v\.cmcc-cs\.cn/.test(ju || "")) return await cmccCCmliveHandshake(st, session, ju, token);
    for (var attempt = 0; attempt < 2; attempt++) {
      var info = await cmccCWxApi(st, session, "POST", "/hlwyxhdhub/api/open/_pub/task/getOneTaskInfo", { jtToken: token });
      var d = (info && info.data) || {};
      if (!d.cToken) return false;
      if (attempt === 1) await cmccCSleep((Math.min(Number(d.scanTime || scan || 0) || 0, 15) + 1) * 1000);
      var fin = await cmccCWxApi(st, session, "POST", "/hlwyxhdhub/api/open/_pub/task/openFinish", { cToken: d.cToken });
      if (fin && fin.code === "SUCCESS") return true;
      if (cmccCTimeUp()) return false;
    }
    return false;
  } catch (e) { return false; }
}
async function cmccCCmliveHandshake(st, session, ju, token) {
  // QWHD 会话换 YDRZ 票据 → 视频站 JWT → advert/signIn 握手（sourceId 017027 为 App 原生值）
  var ref = ju + (ju.indexOf("taskToken=") >= 0 ? "" : ((ju.indexOf("?") >= 0 ? "&" : "?") + "taskToken=" + encodeURIComponent(token)));
  var y = await cmccCHttp("GET", cmccCBase() + "/qwhdhub/user/getYDRZToken?targetSourceId=017027", {
    "Accept": "*/*", "Referer": session.referer || "", "login-check": "1", "x-requested-with": "XMLHttpRequest",
    "User-Agent": cmccCUA(st), "Cookie": session.cookie
  });
  var ydrz = y.json && y.json.data;
  if (!ydrz) return false;
  var login = await cmccCHttp("POST", "https://v.cmcc-cs.cn/cmlive/api/user/auth/cmpassLoginByCmToken",
    { "Accept": "application/json, text/plain, */*", "Content-Type": "application/json", "Origin": "https://v.cmcc-cs.cn", "Referer": ref, "x-requested-with": "XMLHttpRequest", "User-Agent": cmccCUA(st) },
    JSON.stringify({ cmpassToken: ydrz }));
  var jwt = login.json && typeof login.json.object === "string" ? login.json.object : "";
  if (!jwt) return false;
  function cpost(path, body) {
    return cmccCHttp("POST", "https://v.cmcc-cs.cn/cmlive/api" + path,
      { "Accept": "application/json, text/plain, */*", "Content-Type": "application/json", "Origin": "https://v.cmcc-cs.cn", "Referer": ref, "x-requested-with": "XMLHttpRequest", "Authorization": jwt, "User-Agent": cmccCUA(st) },
      JSON.stringify(body));
  }
  var info = await cpost("/advert/signIn/getOneTaskInfo", { taskToken: token });
  var obj = (info.json && info.json.object) || {}, d = obj.data || {};
  if (!info.json || String(info.json.rtnCode) !== "0" || obj.code !== "SUCCESS" || !d.cToken) return false;
  var scan = Math.min(Number(d.scanTime || 0) || 0, 15);
  if (scan && !cmccCTimeUp()) await cmccCSleep((scan + 1) * 1000);
  var fin = await cpost("/advert/signIn/openFinish", { cToken: d.cToken });
  var fobj = (fin.json && fin.json.object) || {};
  return !!(fin.json && String(fin.json.rtnCode) === "0" && fobj.code === "SUCCESS" && fobj.data);
}

// ---------------------------------------------------------------- 2. 天天大转盘
// ⚠️ 这是福建移动「优惠专区」活动（wap.fj.10086.cn BASS 平台），不是全国活动：
// 需要福建 BASS Bearer（st.bassBearer / opts.bearer），现有 QWHD 会话换不出来；
// 非福建号（provinceCode≠591）默认直接跳过、不发请求。海南号大概率没有这个活动，
// 若老板 App 里真有「天天大转盘」，多半是另一套入口，需抓包另接（见 .md）。
// opts: {bearer, max(默认10), doTasks(默认true), force(无视省份守卫), dryRun}
async function cmccFeatLuckWheel(st, session, opts) {
  opts = opts || {};
  try {
    var bearer = String(opts.bearer || (st && (st.bassBearer || st.luckBearer)) || "");
    var prov = String((st && st.base && st.base.provinceCode) || "");
    if (!opts.force && prov && prov !== "591") return "天天大转盘：福建移动专属活动（本号省份码 " + prov + "），跳过";
    if (!bearer) return "天天大转盘：缺福建 BASS Bearer（现有会话换不出来，需抓 wap.fj.10086.cn 的 Authorization），跳过";
    var api = "https://wap.fj.10086.cn/bass-preferentialAreaServer/luck/";
    var headers = { "Authorization": "Bearer " + bearer, "Accept": "*/*", "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148/wkwebview" };
    async function get(path) {
      var r = await cmccCHttp("GET", api + path + "?appId=26&timestamp=" + Date.now(), headers);
      return r.json || { code: r.error ? "-1" : String(r.status), msg: r.error || "响应非 JSON" };
    }
    var idx = await get("index");
    if (String(idx.code) === "401") return "天天大转盘：Bearer 已失效（401），需重新抓";
    if (String(idx.code) !== "0000") return "天天大转盘：index 失败 " + idx.code + " " + (idx.msg || "");
    var surplus = Number((idx.data && idx.data.surplusLuckCount) || 0) || 0;
    var tasks = (idx.data && idx.data.taskList) || [];
    if (opts.dryRun) return "天天大转盘：剩余 " + surplus + " 次，加次数任务 " + tasks.filter(function (t) { return !t.complete; }).length + " 个待办";
    var didTasks = 0;
    if (opts.doTasks !== false) {
      for (var i = 0; i < tasks.length; i++) {
        if (cmccCTimeUp()) break;
        var t = tasks[i];
        if (t.complete || Number(t.taskType) === 3) continue; // 3=请好友帮忙，自己上报不加次数
        if (t.taskUrl && cmccCSafeVisitUrl(String(t.taskUrl).replace("{token}", bearer))) {
          await cmccCHttp("GET", String(t.taskUrl).replace("{token}", bearer), headers);
          await cmccCSleep(800);
        }
        var dr = await get("doTask/" + t.taskType + "/" + t.id);
        if (String(dr.code) === "0000") didTasks++;
        else if (String(dr.code) === "401") return "天天大转盘：刷任务途中 Bearer 失效（401），停止";
        await cmccCSleep(1200);
      }
      if (didTasks) {
        await cmccCSleep(1500);
        var again = await get("index");
        if (String(again.code) === "0000") surplus = Number((again.data && again.data.surplusLuckCount) || 0) || 0;
      }
    }
    if (surplus <= 0) return "天天大转盘：刷任务 " + didTasks + " 个，剩余 0 次，无可抽";
    var n = Math.min(surplus, Number(opts.max || 10) || 10), prizes = [];
    for (var k = 0; k < n; k++) {
      if (cmccCTimeUp()) break;
      var r = await get("join");
      if (String(r.code) === "0000") prizes.push(String((r.data && r.data.prizeName) || "未知奖品"));
      else if (String(r.code) === "1600") break;
      else { prizes.push("失败(" + r.code + " " + (r.msg || "") + ")"); break; }
      await cmccCSleep(1500);
    }
    return "天天大转盘：刷任务 " + didTasks + " 个，抽 " + prizes.length + " 次" + (prizes.length ? "：" + prizes.join(" / ") : "");
  } catch (e) { return "天天大转盘失败：" + cmccCError(e); }
}

// ---------------------------------------------------------------- 灵犀共用
// 链路：POST wx.10086.cn/api/nguac/model/sso/jsession {jsessionid,uid,…} → authCode
//     → POST h.app.coc.10086.cn/lingxi/api/v1/chat（authtoken 头）→ SSE 文本/卡片
async function cmccCLingxiAuth(st, session) {
  var ids = cmccCAppIds(st);
  if (!ids.uid) return { error: "缺 UID（完整 appToken 里才有，mint 刷新后会丢；需捕获侧单独存 st.uid）" };
  var jsids = [];
  if (ids.jsessionid) jsids.push(ids.jsessionid);
  jsids.push(typeof cmccUuid === "function" ? cmccUuid() : (Date.now() + "-" + Math.random().toString(16).slice(2)));
  for (var i = 0; i < jsids.length; i++) {
    var body = { jsessionid: jsids[i], uid: ids.uid, comment: "SessionServer-unity", path: "/", ticketId: ids.ticketId || "SuZhou" };
    var r = await cmccCHttp("POST", cmccCBase() + "/api/nguac/model/sso/jsession", {
      "Accept": "*/*", "Content-Type": "text/plain", "Origin": "https://h.app.coc.10086.cn",
      "Referer": "https://h.app.coc.10086.cn/", "User-Agent": cmccCUA(st),
      "Cookie": (session && session.cookie) || ""
    }, JSON.stringify(body));
    var auth = r.json && r.json.bean && r.json.bean.authCode;
    if (r.json && String(r.json.rtnCode) === "0" && auth) return { auth: String(auth), jsessionid: jsids[i] };
  }
  return { error: "jsession 未返回 authCode（QWHD 会话或 UID 可能已过期）" };
}
function cmccCRandId(n) {
  var s = "", chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  for (var i = 0; i < n; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}
async function cmccCLingxiChat(st, session, msg, inputType) {
  var a = await cmccCLingxiAuth(st, session);
  if (a.error) return { error: a.error, text: "", cards: [] };
  var page = "https://wx.10086.cn/website/largemodel/h5new/assistant/index.html";
  var body = {
    sessionId: cmccCRandId(32), msg: msg, type: "2", requestId: cmccCRandId(16),
    tokenId: a.jsessionid,
    extInfo: {
      callId: "lingxi" + cmccCRandId(28),
      device: { netType: "", osType: "ios", appVersion: "12.5.9", phoneBrand: "apple" },
      scene: { brand: "iPhone", initPageUrl: page, latestPageUrl: page, pageTitle: "灵犀", pageType: "1", ext: { entranceType: "前置触点-tab", messageType: "floattab" } },
      productExplain: [], orderExplain: [], location: {}, uiState: "FullScreen", evaluateStatus: "", evaluateLastTime: ""
    },
    videoEnabled: false, inputType: inputType || "CardTouch"
  };
  var r = await cmccCHttp("POST", "https://h.app.coc.10086.cn/lingxi/api/v1/chat", {
    "Accept": "text/event-stream", "authtoken": a.auth, "sdkappkey": "zgydAppSDK",
    "Origin": cmccCBase(), "Referer": cmccCBase() + "/", "Content-Type": "application/json",
    "User-Agent": cmccCUA(st)
  }, JSON.stringify(body));
  if (!r.body) return { error: "灵犀聊天无响应" + (r.error ? "（" + r.error + "）" : "（HTTP " + r.status + "）"), text: "", cards: [] };
  return cmccCParseSse(r.body);
}
// 解析灵犀 SSE：收集 Txt 文本、<card> 卡片、Bubble/Card 对象里的全部字符串
function cmccCParseSse(text) {
  var texts = [], cards = [], strings = [];
  function harvest(v, depth) {
    if (depth > 6 || v == null) return;
    if (typeof v === "string") { if (v) strings.push(v); return; }
    if (Array.isArray(v)) { v.forEach(function (x) { harvest(x, depth + 1); }); return; }
    if (typeof v === "object") Object.keys(v).forEach(function (k) { harvest(v[k], depth + 1); });
  }
  String(text || "").split(/\r?\n/).forEach(function (line) {
    line = line.trim();
    if (line.indexOf("data:") === 0) line = line.slice(5).trim();
    if (!line || line === "[DONE]") return;
    var obj = null;
    try { obj = JSON.parse(line); } catch (e) { return; }
    var data = obj && obj.data;
    if (!data || typeof data !== "object") return;
    if (data.type === "Txt" && typeof data.content === "string") {
      var content = data.content;
      var m = /<card>(\{[\s\S]*?\})<\/card>/.exec(content);
      if (m) {
        try {
          var card = JSON.parse(m[1]);
          var slots = (card.data && card.data.cardslots) || [];
          slots.forEach(function (slot) {
            var rtn = String(slot.rtnText || "");
            var tm = /[?&]lingxi_sign_token=([^&]+)/.exec(rtn);
            if (rtn && tm) cards.push({ name: String(slot.cardName || ""), top: String(slot.topText || ""), desc: String(slot.descriptionText || ""), url: rtn, token: decodeURIComponent(tm[1]), pageId: (rtn.split("?")[0].replace(/\/$/, "").split("/").pop() || "") });
          });
          harvest(card, 0);
        } catch (e) {}
        content = content.replace(/<card>[\s\S]*?<\/card>/g, "");
      }
      if (content.trim()) texts.push(content.trim());
      harvest(content, 0);
    } else if (data.type === "Bubble" || data.type === "Card") {
      harvest(data.content, 0);
    }
  });
  return { error: "", text: texts.join("\n"), cards: cards, strings: strings };
}
// 从回复里抠「口令是XXXX」候选（猜口令选项/外部帖子同款形态）
function cmccCPasswordCandidates(parsed) {
  var out = [], seen = {};
  (parsed.strings || []).concat([parsed.text || ""]).forEach(function (s) {
    var re = /口令是\s*([^\s，。；、"'<>\/\\|]{2,12})/g, m;
    while ((m = re.exec(String(s)))) {
      var pw = m[1].replace(/[）)】\]]+$/, "");
      if (pw && !seen[pw]) { seen[pw] = 1; out.push(pw); }
    }
  });
  return out;
}
function cmccCExcerpt(s, n) {
  s = String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  return s.length > (n || 120) ? s.slice(0, n || 120) + "…" : s;
}

// ---------------------------------------------------------------- 3. 灵犀口令抢券
// 玩法（公开活动说明+社区实测）：每周二/周四 10:00 发当日口令随机得 0.5~9 元话费券；
// 前一天（周一/周三）发「猜口令赢抢先」→ 选项里选对「口令是XXXX」解锁次日 9:50 提前场。
// 口令本身每天变、官方在公众号/微博公布，脚本无法凭空知道哪个选项是对的：
//   - 有外部口令源时传 opts.password（或提前存 st.lingxiPassword），本函数负责解锁+卡点发；
//   - 没口令时只把猜口令选项抠出来存 st.lingxiPasswordOptions 并在结果里报出，等外部确认。
// 时机：本函数按北京时间自动分流（猜口令日/抢券日/其它日），但要在 9:50/10:00 卡点，
// 模块需另加周二周四 9:50（或 10:00）的 cron 入口调用它，8:05 的签到轮次抢不到大额。
// opts: {password, mode: "auto"|"guess"|"claim", force(无视星期/时段守卫)}
async function cmccFeatLingxiPassword(st, session, opts) {
  opts = opts || {};
  try {
    var bj = cmccCBeijing();
    var isClaimDay = bj.weekday === 2 || bj.weekday === 4;      // 周二/周四
    var isGuessDay = bj.weekday === 1 || bj.weekday === 3;      // 周一/周三（次日抢券）
    var mode = opts.mode || (isClaimDay ? "claim" : "guess");
    var password = String(opts.password || (st && st.lingxiPassword) || "").replace(/^口令是/, "").trim();
    if (mode === "guess") {
      if (!isGuessDay && !opts.force) return "灵犀口令：今天不是猜口令日（周一/周三猜、周二/周四抢），跳过";
      if (password) {
        // 已知口令：直接发「口令是XXXX」解锁提前场并存下来给明天卡点用
        var unlock = await cmccCLingxiChat(st, session, "口令是" + password, "TextInput");
        if (unlock.error) return "灵犀口令：解锁失败，" + unlock.error;
        st.lingxiPassword = password; st.lingxiPasswordAt = Date.now(); cmccCSave(st);
        return "灵犀口令：已用口令「" + password + "」解锁提前场（明早 9:50 发口令抢券）" +
          (unlock.text ? "；灵犀回复：" + cmccCExcerpt(unlock.text, 80) : "");
      }
      var guess = await cmccCLingxiChat(st, session, "猜口令赢抢先", "TextInput");
      if (guess.error) return "灵犀口令：猜口令失败，" + guess.error;
      var cands = cmccCPasswordCandidates(guess);
      if (cands.length) {
        st.lingxiPasswordOptions = cands; st.lingxiPasswordOptionsAt = Date.now(); cmccCSave(st);
        return "灵犀口令：猜口令选项 " + cands.length + " 个（" + cands.join(" / ") + "），需外部确认哪个是对的，确认后存 st.lingxiPassword 或传 opts.password 再跑一次解锁";
      }
      return "灵犀口令：没抠到猜口令选项，灵犀回复：" + (cmccCExcerpt(guess.text, 120) || "（空）");
    }
    // claim：抢券日发口令本体
    if (!isClaimDay && !opts.force) return "灵犀口令：今天不是抢券日（周二/周四），跳过";
    if (!password) return "灵犀口令：没有当日口令（需外部口令源：公众号/微博/社区帖子，或前一天猜口令确认后存 st.lingxiPassword），无法抢券";
    var mins = bj.h * 60 + bj.mi;
    if (!opts.force && mins < 9 * 60 + 50) return "灵犀口令：还没到 9:50 提前场（口令已备好「" + password + "」，到点再发）";
    var claim = await cmccCLingxiChat(st, session, password, "TextInput");
    if (claim.error) return "灵犀口令：发口令失败，" + claim.error;
    var all = (claim.text || "") + " " + (claim.strings || []).join(" ");
    var coupon = /([0-9]+(?:\.[0-9]+)?\s*元[^，。；\s]{0,12}券)/.exec(all);
    if (/已领取|已参与|已抽|重复/.test(all) && !coupon) return "灵犀口令：今日已参与/已领取（灵犀回复：" + cmccCExcerpt(claim.text, 80) + "）";
    if (coupon || /恭喜|获得|到账|已发放/.test(all)) {
      st.lingxiPasswordClaimedAt = Date.now(); cmccCSave(st);
      return "灵犀口令抢券成功" + (coupon ? "：" + coupon[1] : "") + (claim.text ? "；灵犀回复：" + cmccCExcerpt(claim.text, 100) : "");
    }
    return "灵犀口令：已发口令「" + password + "」，结果未确认，灵犀回复：" + (cmccCExcerpt(claim.text, 120) || "（空）");
  } catch (e) { return "灵犀口令失败：" + cmccCError(e); }
}

// ---------------------------------------------------------------- 4. 灵犀福利官
// 每日打卡：灵犀聊天发「灵犀福利官」→ 卡片带 lingxi_sign_token →
// POST /qwhdhub/api/diyLxWelfareOfficer/diyFinishClockIn {lxParam, channelName}。
// channelName 按当天星期（MONDAY_ACTIVITY…SUNDAY_ACTIVITY，上游实测）；
// 卡片 topText/pageId 已知映射优先。opts: {channel, dryRun}
async function cmccFeatLingxiWelfare(st, session, opts) {
  opts = opts || {};
  try {
    if (!session || !session.cookie) return "灵犀福利官：无活动会话，跳过";
    var chat = await cmccCLingxiChat(st, session, "灵犀福利官", "CardTouch");
    if (chat.error) return "灵犀福利官：" + chat.error;
    if (!chat.cards.length) {
      if (/已完成今日/.test(chat.text) && /打卡/.test(chat.text)) return "灵犀福利官：今日已打卡";
      return "灵犀福利官：未拿到今日卡片（灵犀回复：" + (cmccCExcerpt(chat.text, 80) || "空") + "）";
    }
    var card = chat.cards[0];
    var weekdayChannel = ["SUNDAY_ACTIVITY", "MONDAY_ACTIVITY", "TUESDAY_ACTIVITY", "WEDNESDAY_ACTIVITY", "THURSDAY_ACTIVITY", "FRIDAY_ACTIVITY", "SATURDAY_ACTIVITY"][cmccCBeijing().weekday];
    var channel = String(opts.channel || "");
    if (!channel && card.top === "追剧视频日") channel = "SUNDAY_ACTIVITY";
    if (!channel && card.pageId === "1126082530") channel = "SUNDAY_ACTIVITY";
    if (!channel) channel = weekdayChannel;
    var head = "灵犀福利官：卡片「" + (card.top || card.name || "?") + "」";
    if (opts.dryRun) return head + "，channel " + channel + "（dry-run，不打卡）";
    var r = await cmccCWxApi(st, session, "POST", "/qwhdhub/api/diyLxWelfareOfficer/diyFinishClockIn",
      { lxParam: card.token, channelName: channel }, card.url);
    if (r && r.code === "SUCCESS") return head + "，打卡成功";
    if (r && /今日已打卡|已打卡/.test(String(r.msg || ""))) return head + "，今日已打卡";
    return head + "，打卡失败 " + ((r && (r.code + " " + (r.msg || ""))) || "");
  } catch (e) { return "灵犀福利官失败：" + cmccCError(e); }
}

// ---------------------------------------------------------------- 5. 福利中心活动
// 按「领券中心」移植（touch.10086.cn 券池：福利/领券页里可直接领的免费券）：
//   initMessage（UID 换 jsessionid-cmcc）→ couponQry 拉券池 → couponReceive 逐张领。
// 只领免费无门槛券：付费流量业务券、充值/首充/开通/助力/满额门槛券一律跳过（不花钱原则）。
// 封包：双层 base64 → AES-CBC(key=iv=043AOQGK6ykklyZA)，复用现有 CM_AES。
// 需要 UID + 手机号；省份/地市取 st.base（应为抓包真值，如海南 898/0898）。
// opts: {dryRun, maxClaim(默认10)}
var CMCC_C_VOUCHER_KEY = "043AOQGK6ykklyZA";
function cmccCVoucherEncode(obj, doubleB64) {
  var raw = typeof obj === "string" ? obj : JSON.stringify(obj);
  var ct = CM_AES.encrypt(cmUtf8Enc(raw), cmccBytes(CMCC_C_VOUCHER_KEY), cmccBytes(CMCC_C_VOUCHER_KEY));
  var b = cmB64Enc(ct);
  return doubleB64 ? cmB64Enc(cmUtf8Enc(b)) : b;
}
function cmccCVoucherDecode(value) {
  var raw = cmB64Dec(String(value || "").replace(/\s+/g, ""));
  if (!raw) return null;
  var inner = cmB64Dec(cmUtf8Dec(raw).replace(/\s+/g, ""));
  if (!inner) return null;
  var pt = CM_AES.decrypt(inner, cmccBytes(CMCC_C_VOUCHER_KEY), cmccBytes(CMCC_C_VOUCHER_KEY));
  return pt ? cmUtf8Dec(pt) : null;
}
// HMAC-MD5(key="", "B3A128FA"+UID+"B3A128FA")，字节级 MD5（现有 cmMd5 只吃字符串）
function cmccCMd5Bytes(input) {
  var n = input.length, words = ((n + 8) >>> 6) + 1, X = new Int32Array(words * 16), i;
  for (i = 0; i < n; i++) X[i >> 2] |= input[i] << ((i % 4) * 8);
  X[n >> 2] |= 0x80 << ((n % 4) * 8);
  X[words * 16 - 2] = n * 8;
  var K = cmccCMd5Bytes.K;
  if (!K) { K = cmccCMd5Bytes.K = new Int32Array(64); for (i = 0; i < 64; i++) K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) | 0; }
  var R = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  var A = 0x67452301, B = 0xefcdab89 | 0, C = 0x98badcfe | 0, D = 0x10325476;
  for (var o = 0; o < X.length; o += 16) {
    var a = A, b = B, c = C, d = D;
    for (i = 0; i < 64; i++) {
      var f, g, q = i >> 4;
      if (q === 0) { f = (b & c) | (~b & d); g = i; }
      else if (q === 1) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (q === 2) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
      else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      var s = R[q * 4 + (i % 4)], t = (a + f + K[i] + X[o + g]) | 0, tmp = d;
      d = c; c = b; b = (b + ((t << s) | (t >>> (32 - s)))) | 0; a = tmp;
    }
    A = (A + a) | 0; B = (B + b) | 0; C = (C + c) | 0; D = (D + d) | 0;
  }
  var out = new Uint8Array(16), arr = [A, B, C, D];
  for (i = 0; i < 4; i++) for (var j = 0; j < 4; j++) out[i * 4 + j] = (arr[i] >>> (j * 8)) & 255;
  return out;
}
function cmccCHmacMd5EmptyKey(msg) {
  var msgBytes = cmUtf8Enc(msg), inner = new Uint8Array(64 + msgBytes.length), i;
  for (i = 0; i < 64; i++) inner[i] = 0x36;
  inner.set(msgBytes, 64);
  var innerDigest = cmccCMd5Bytes(inner);
  var outer = new Uint8Array(64 + 16);
  for (i = 0; i < 64; i++) outer[i] = 0x5c;
  outer.set(innerDigest, 64);
  var digest = cmccCMd5Bytes(outer), hex = "";
  for (i = 0; i < 16; i++) hex += (digest[i] < 16 ? "0" : "") + digest[i].toString(16);
  return hex;
}
function cmccCIsPaidCoupon(text) {
  var t = String(text || "");
  if (/元购|元办|元享|元升级|元包|元\/月|业务券/.test(t)) return true;
  var m = /^\s*(\d+(?:\.\d+)?)\s*元/.exec(t);
  return !!(m && Number(m[1]) > 0 && (/流量|日包|月包/.test(t) || /\d+(?:\.\d+)?\s*(GB|G|MB|M)\b/i.test(t)));
}
function cmccCIsThresholdCoupon(text) {
  var t = String(text || "").replace(/无门槛/g, "");
  return /门槛|充值|首充|续费|开通|办理|助力|满/.test(t);
}
async function cmccFeatVoucherCenter(st, session, opts) {
  opts = opts || {};
  try {
    var ids = cmccCAppIds(st), phone = cmccCPhone(st);
    if (!ids.uid) return "福利中心：缺 UID（完整 appToken 里才有，mint 刷新后会丢；需捕获侧单独存 st.uid），跳过";
    if (!/^1\d{10}$/.test(phone)) return "福利中心：缺手机号，跳过";
    var base = (st && st.base) || {};
    var prov = String(base.provinceCode || "898"), city = String(base.cityCode || "0898");
    var host = "https://touch.10086.cn";
    var ua = cmccCUA(st);
    var hdrInit = { "Accept": "*/*", "Content-Type": "application/json; charset=UTF-8", "Origin": host, "Referer": host + "/i/mobile/mycoupons.html", "User-Agent": ua };
    var device = { sb: "apple", sn: "iPhone11,6", osType: "ios", packageName: "cn.10086.app", imei: "A1C862F4CC5F41BCA26D692E5218C1D", loginProvince: prov, loginCity: city };
    var initData = cmccCVoucherEncode({ UID: ids.uid, sign: cmccCHmacMd5EmptyKey("B3A128FA" + ids.uid + "B3A128FA"), deviceInfo: device }, false);
    var init = await cmccCHttp("POST", host + "/i/v1/cust/initMessage?" + Date.now(), hdrInit, JSON.stringify({ data: initData, channel: "12" }));
    if (!init.json || String(init.json.retCode) !== "000000") {
      // 999999多为UID/渠道不匹配：换channel+领券页Referer重试一次
      var hdr2 = Object.assign({}, hdrInit, { "Referer": host + "/i/mobile/vouchercent.html" });
      init = await cmccCHttp("POST", host + "/i/v1/cust/initMessage?" + Date.now(), hdr2, JSON.stringify({ data: initData, channel: "11" }));
    }
    if (!init.json || String(init.json.retCode) !== "000000") {
      return "本次跳过（服务端 " + ((init.json && init.json.retCode) || init.error || ("HTTP " + init.status)) + "，UID可能已过期；进中国移动App领券中心一次刷新后再跑，下次自动重试）";
    }
    var setCookie = "";
    Object.keys(init.headers || {}).forEach(function (k) { if (k.toLowerCase() === "set-cookie") setCookie = String(init.headers[k]); });
    var jsid = cmccCCookieVal(setCookie, "jsessionid-cmcc");
    if (!jsid) return "福利中心：initMessage 未下发 jsessionid-cmcc，跳过";
    var hdrApi = { "Accept": "application/json, text/javascript, */*; q=0.01", "Content-Type": "application/json; charset=UTF-8", "Origin": host, "Referer": host + "/i/mobile/vouchercent.html", "x-requested-with": "XMLHttpRequest", "User-Agent": ua, "Cookie": "jsessionid-cmcc=" + jsid };
    function msgId() { return cmccCVoucherEncode(String(Date.now()) + cmccCRandId(12).toLowerCase(), true); }
    var seg = encodeURIComponent(cmccCVoucherEncode(phone, true));
    var qry = await cmccCHttp("POST", host + "/i/v1/cust/couponQry/" + seg, hdrApi, JSON.stringify({
      inParam: cmccCVoucherEncode({ busiType: "jx", areaCode: prov, channelId: "11", loginNo: phone, loginType: "0", isQuality: "0", obtainBusi: "lqzx", recommendChannel: "11" }, true),
      msgId: msgId()
    }));
    if (!qry.json || String(qry.json.retCode) !== "000000") return "福利中心：couponQry 失败 " + ((qry.json && (qry.json.retCode + " " + (qry.json.retMsg || ""))) || qry.error || "");
    var outParam = qry.json.data && qry.json.data.outParam;
    var plain = outParam ? cmccCVoucherDecode(outParam) : null;
    var payload = null;
    try { payload = JSON.parse(plain || ""); } catch (e) {}
    if (!payload) return "福利中心：券池响应解密/解析失败，跳过";
    var rows = [];
    (payload.busiData || []).forEach(function (group) {
      (group.batchInfo || []).forEach(function (item) {
        rows.push({
          batchID: item.batchID || "", cardName: item.cardName || "", cardInfo: item.cardInfo || "",
          couponValue: item.couponValue || "", unitName: item.unitName || "",
          eff: String(item.obtainEffTime || ""), exp: String(item.obtainExpTime || ""),
          obtained: Number(item.userObtainNum || 0) || 0
        });
      });
    });
    var bj = cmccCBeijing(), z = function (x) { return String(x).padStart(2, "0"); };
    var stamp = "" + bj.y + z(bj.mo) + z(bj.d) + z(bj.h) + z(bj.mi) + "00";
    var ready = [], paid = 0, threshold = 0;
    rows.forEach(function (row) {
      var text = row.cardName + " " + row.cardInfo;
      if (cmccCIsPaidCoupon(text)) { paid++; return; }
      if (cmccCIsThresholdCoupon(text)) { threshold++; return; }
      if (!row.batchID || row.obtained > 0) return;
      if (row.eff && row.eff > stamp) return;
      if (row.exp && row.exp < stamp) return;
      ready.push(row);
    });
    var head = "福利中心：券池 " + rows.length + " 张，可领免费无门槛 " + ready.length + " 张（付费跳过 " + paid + "，有门槛跳过 " + threshold + "）";
    if (opts.dryRun || !ready.length) return head + (ready.length ? "；待领：" + ready.map(function (r) { return r.cardName; }).join("、") : "");
    var gotNames = [], fails = [], cap = Math.min(ready.length, Number(opts.maxClaim || 10) || 10);
    for (var i = 0; i < cap; i++) {
      if (cmccCTimeUp()) { fails.push("时限到，剩余下次再领"); break; }
      var row = ready[i];
      var rec = await cmccCHttp("POST", host + "/i/v1/cust/couponReceive/" + seg, hdrApi, JSON.stringify({
        inParam: cmccCVoucherEncode({ loginNo: phone, loginType: "0", channelId: "11", oprType: "2", batchID: row.batchID, areaCode: "100", payCode: "11" }, true),
        msgId: msgId()
      }));
      var code = rec.json ? String(rec.json.retCode) : "";
      if (code === "000000") gotNames.push(row.cardName + (row.couponValue ? " " + row.couponValue + row.unitName : ""));
      else if (code === "060209") { /* 已领取，静默 */ }
      else fails.push(row.cardName + "（" + (code || rec.error || "无响应") + " " + ((rec.json && rec.json.retMsg) || "") + "）");
      await cmccCSleep(500);
    }
    return head + "；已领 " + gotNames.length + " 张" + (gotNames.length ? "：" + gotNames.join("、") : "") +
      (fails.length ? "；失败：" + fails.join("、") : "");
  } catch (e) { return "福利中心失败：" + cmccCError(e); }
}


// ===== 全套功能开关（2027-01-02 老板截图功能，环境变量填 1 开 0 关，默认按截图）=====
function cmccFeatOn(name, defOn){
  try{var v=CTX&&CTX.env&&CTX.env[name];if(v==null||v==="")return defOn;
  return !(v==="0"||v===0||v==="false"||v==="#");}catch(e){return defOn;}
}
async function cmccRunFeatures(st, session, slot){
  var lines=[];
  var feats=[
    ["周三充值日打卡",true,function(){return cmccFeatWedClock(st,session);}],
    ["周三抢券",true,function(){return cmccFeatWedGrab(st,session);}],
    ["AI豆任务",true,function(){return cmccFeatAiBeans(st,session);}],
    ["天天大转盘",true,function(){return cmccFeatLuckWheel(st,session);}],
    ["AI豆苗养成记",true,function(){return cmccFeatSeed(st,session);}],
    ["周末拓展活动",true,function(){return cmccFeatWeekend(st,session);}],
    ["周六游戏中心抽奖",true,function(){return cmccFeatSaturdayGameLottery(st,session);}],
    ["周六抽奖",true,function(){return cmccFeatSaturdayLottery(st,session);}],
    ["周日抽奖",true,function(){return cmccFeatSundayLottery(st,session);}],
    ["灵犀福利官",true,function(){return cmccFeatLingxiWelfare(st,session);}],
    ["灵犀口令抢券",true,function(){var pw="";try{pw=(CTX.env&&CTX.env["灵犀口令"])||"";}catch(e){}return cmccFeatLingxiPassword(st,session,pw?{password:pw}:{});}],
    ["福利中心活动",true,function(){return cmccFeatVoucherCenter(st,session);}],
    ["AI豆兑换话费券",false,function(){return cmccFeatGoldExchange(st,session);}],
    ["限时秒杀抢券",false,function(){return cmccFeatSeckill(st,session);}]
  ];
  // 定时槽位只跑对应功能，主槽位/手动跑全部
  var slotMap={"wedgrab":["周三抢券"],"lingxi":["灵犀口令抢券"],"welfare":["灵犀福利官"],
    "sat":["周六抽奖","周六游戏中心抽奖","周末拓展活动"],"sun":["周日抽奖","周末拓展活动"]};
  var only=slotMap[slot]||null;
  var ranWeekend=false;
  function stripDup(name,r){
    r=String(r||"");
    // 别名补齐(2027-01-02组C)：灵犀口令/AI豆兑换/限时秒杀 的返回前缀比功能名短，
    // 不补会拼成「灵犀口令抢券：灵犀口令：…」重复前缀
    var aliases=[name,"福利中心","周三充值日","AI豆苗养成记","灵犀口令","AI豆兑换","限时秒杀"];
    for(var k=0;k<3;k++){
      var changed=false;
      for(var a=0;a<aliases.length;a++){
        if(r.indexOf(aliases[a]+"：")===0){r=r.slice(aliases[a].length+1);changed=true;}
        else if(r.indexOf(aliases[a])===0 && name.indexOf(aliases[a])===0){r=r.slice(aliases[a].length);changed=true;}
      }
      if(!changed)break;
    }
    return r.replace(/^[:：\s]+/,"");
  }
  for(var i=0;i<feats.length;i++){
    var name=feats[i][0];
    if(only&&only.indexOf(name)<0)continue;
    if(!cmccFeatOn(name,feats[i][1]))continue;
    if(cmccRemainingMs()<8000){lines.push(name+"：时限将到，留待下次");break;}
    if(ranWeekend && (name==="周六游戏中心抽奖"||name==="周六抽奖"||name==="周日抽奖")){
      lines.push(name+"：已并入周末拓展活动同轮跑过，不重复");continue;}
    try{var r=await feats[i][2]();if(name==="周末拓展活动")ranWeekend=true;
      if(r)lines.push(name+"："+stripDup(name,r).slice(0,220));}
    catch(e){lines.push(name+"：失败 "+cmccError(e).slice(0,80));}
    try{cmccSave(st);}catch(e){}
  }
  return lines;
}
// 定时槽位：主签到(签到小时/分钟) + 周三7:58抢券 + 灵犀口令9:50 + 福利官8:10 + 周六12:05 + 周日9:05
function cmccDueSlot(){
  var n=new Date(),mins=n.getHours()*60+n.getMinutes(),dow=n.getDay();
  var st=cmccSignTime();
  var slots=[["main",st.h*60+st.m,true]];
  if(dow===3)slots.push(["wedgrab",7*60+58,cmccFeatOn("周三抢券",true)]);
  slots.push(["welfare",8*60+10,cmccFeatOn("灵犀福利官",true)]);
  slots.push(["lingxi",9*60+50,cmccFeatOn("灵犀口令抢券",true)]);
  if(dow===6)slots.push(["sat",12*60+5,cmccFeatOn("周六抽奖",true)]);
  if(dow===0)slots.push(["sun",9*60+5,cmccFeatOn("周日抽奖",true)]);
  var today=cmccLocalToday(),done=[];
  try{var s=CTX.storage.getJSON('cmcc_feat_slots_v1');if(s&&s.date===today)done=s.done||[];}catch(e){}
  for(var i=0;i<slots.length;i++){
    if(!slots[i][2])continue;
    if(mins>=slots[i][1]&&done.indexOf(slots[i][0])<0){
      if(slots[i][0]==="main"){try{var a=CTX.storage.getJSON('cmcc_egern_attempt_v1');if(a&&a.ts&&Date.now()-a.ts<30*60*1000)continue;}catch(e){}}
      return slots[i][0];}
  }
  return null;
}
function cmccMarkSlot(slot){
  if(!slot)return;var today=cmccLocalToday(),done=[];
  try{var s=CTX.storage.getJSON('cmcc_feat_slots_v1');if(s&&s.date===today)done=s.done||[];}catch(e){}
  if(done.indexOf(slot)<0)done.push(slot);
  try{CTX.storage.setJSON('cmcc_feat_slots_v1',{date:today,done:done});}catch(e){}
}

async function cmccTask(slot) {
    var st = cmccLoad();
    cmccEnsureBase(st);
    if (!cmccStoredSession(st) && !st.jwt && !st.appToken && !st.tpl) {
        cmccNotifyFail("尚未获取 CK", "请打开中国移动 App → 我的 → 签到有礼，进入签到页一次后自动获取");
        return;
    }
    var today = cmccToday();
    var lines = []; var cmccGain = ''; var cmccAwards = [];
    var session = cmccStoredSession(st);
    var refreshed = false;

    async function refresh() {
        refreshed = true;
        session = await cmccEstablish(st, true);
        return session;
    }

    async function status() {
        if (!session) await refresh();
        return await cmccSafeMark(st, session, "mark31/markstatus", {});
    }

    function accOf(d) {
        return d && d.userinfo && d.userinfo.accumulateTimes != null ? d.userinfo.accumulateTimes : "?";
    }

    // 签到任务开关(2027-01-02组C接上)：填0跳过主签到+领奖，只跑已开功能；
    // 不写 daily 已签记录，免得关着时误报已签、开回来当天被挡
    if(!cmccFeatOn("签到任务",true)){
        if(!session){try{await refresh();}catch(e){}}
        var offLines=["签到任务：已关（跳过主签到+领奖）"];
        try{var offFeat=await cmccRunFeatures(st,session,slot);
          for(var oi=0;oi<offFeat.length;oi++)offLines.push(offFeat[oi]);}
        catch(e){offLines.push("全套功能："+cmccError(e).slice(0,100));}
        try{var od=CTX.storage.getJSON('cmcc_egern_daily_v1');
          if(od&&od.date===cmccLocalToday())
            cmccSaveDaily(od.gain||'',od.status||'',offLines.join('；'),od.acc,od.phone||'',true);}catch(e){}
        cmccLog(offLines.join(" | "));
        cmccNotify(offLines[0],offLines.slice(1).join("\n"));
        return;
    }
    var stResp = await status();
    if (stResp && stResp.code === "__ERR__") throw new Error("查询签到状态失败：" + cmccMarkError(stResp));
    if (!stResp || stResp.code !== "SUCCESS") {
        if (!refreshed) {
            cmccLog("现有 CK 失效，刷新 CK 后重试");
            await refresh();
            stResp = await status();
        }
        if (!stResp || stResp.code !== "SUCCESS") throw new Error("查询签到状态失败：" + cmccMarkError(stResp));
    }
    var data = stResp.data || {};
    var acc = accOf(data);
    if (cmccSignedToday(data, today)) {
        lines.push("今日已签到（累计 " + acc + " 天）");
    } else {
        var mark = await cmccSafeMark(st, session, "mark31/domark", { date: today });
        if (!cmccMarkOk(mark)) {
            var probe = await cmccSafeMark(st, session, "mark31/markstatus", {});
            if (probe && probe.code === "SUCCESS") {
                data = probe.data || data;
                acc = accOf(data);
                if (cmccSignedToday(data, today)) {
                    mark = { code: "SUCCESS", status: "HAVE_MARKED", msg: "已签", data: data };
                } else {
                    throw new Error("签到失败：" + cmccMarkError(mark));
                }
            } else if (!refreshed && probe && probe.code !== "__ERR__") {
                cmccLog("签到失败且 CK 失效，刷新 CK 后重试");
                await refresh();
                var chk = await cmccSafeMark(st, session, "mark31/markstatus", {});
                if (chk && chk.code === "SUCCESS") {
                    data = chk.data || data;
                    acc = accOf(data);
                }
                if (cmccSignedToday(data, today)) {
                    mark = { code: "SUCCESS", status: "HAVE_MARKED", msg: "已签", data: data };
                } else {
                    mark = await cmccSafeMark(st, session, "mark31/domark", { date: today });
                }
            } else {
                throw new Error("签到失败：" + cmccMarkError(mark));
            }
        }
        if (!cmccMarkOk(mark)) throw new Error("签到失败：" + cmccMarkError(mark));
        var again = await cmccSafeMark(st, session, "mark31/markstatus", {});
        if (again && again.code === "SUCCESS") {
            data = again.data || data;
            acc = accOf(data);
        } else if (mark && mark.data && Array.isArray(mark.data.taskAwardChance)) {
            data.taskAwardChance = mark.data.taskAwardChance;
        }
        if (mark.status === "HAVE_MARKED") {
            lines.push("今日已签到（累计 " + acc + " 天）");
        } else {
            var prize = mark.data && mark.data.markPrize && mark.data.markPrize.name ? mark.data.markPrize.name : "";
            cmccGain = prize || "签到成功"; lines.push("签到成功（累计 " + acc + " 天）" + (prize ? "，获得：" + prize : ""));
        }
    }
    // 今日已签一经确认先落盘再领奖：领奖阶段挂起/被杀也不会丢掉成功记录，
    // 否则 cron 会在节流窗口后整轮重跑（原逻辑只在全部领完后才存）。
    st.lastRun = new Date().toISOString();
    st.lastDate = today;
    st.lastResult = lines.join("；");
    cmccSave(st);
    cmccSaveDaily(cmccGain || '今日已签到', lines[0] || '', '', acc, cmccMaskPhone(cmccStatePhone(st)), true);
    var chances = Array.isArray(data.taskAwardChance) ? data.taskAwardChance : [];
    if (!chances.length) lines.push("可领奖励：无");
    for (var j = 0; j < chances.length; j++) {
        if (cmccRemainingMs() < 3000) { lines.push("剩余奖励留待下次领取（任务时限）"); break; }
        var t = chances[j] || {};
        if (!t.id) continue;
        var r = await cmccSafeMark(st, session, "mark31/taskAward/" + encodeURIComponent(String(t.id)), {});
        var pn = r && r.data && r.data.prizeName ? r.data.prizeName : "";
        if (r && r.code === "SUCCESS" && pn) { cmccAwards.push(pn); lines.push("领奖：" + pn); }
        else lines.push("领奖 " + t.id + "：" + ((r && (r.msg || r.status || r.code)) || "失败"));
        await cmccSleep(Math.min(1200, Math.max(0, cmccRemainingMs() - 2000)));
    }
    var featLines=[];
    try{featLines=await cmccRunFeatures(st,session,slot);}catch(e){featLines=["全套功能："+cmccError(e).slice(0,100)];}
    for(var fi=0;fi<featLines.length;fi++)lines.push(featLines[fi]);
    var isSlotRound=!!slot&&slot!=="main";
    st.lastRun = new Date().toISOString();
    st.lastDate = today;
    // 槽位轮只跑子集：lastResult 与 daily 明细都合并，不冲主轮全套明细
    st.lastResult = isSlotRound?cmccMergeExtra(st.lastResult||'',lines.join("；")):lines.join("；");
    cmccSave(st);
    cmccSaveDaily(cmccGain || (cmccAwards.length ? cmccAwards.join('、') : '今日已签到'),
      lines[0] || '', (cmccAwards.length ? '领奖：' + cmccAwards.join('、') + '；' : '') + featLines.join('；'),
      acc, cmccMaskPhone(cmccStatePhone(st)), isSlotRound);
    cmccLog(lines.join(" | "));
    if (lines.length === 1) cmccNotify(lines[0], "");
    else cmccNotify(lines[0], lines.slice(1).join("\n"));
}

function cmccRewrite() {
    if (typeof $response !== "undefined" && $response) {
        cmccOnResponse();
        return;
    }
    if (typeof $request !== "undefined" && $request) {
        var url = $request.url || "";
        if (/\/qwhdsso\/appTokenLogin/i.test(url) || /\/biz-orange\/LN\/.+\/autoLogin/i.test(url)) cmccOnRequestBody();
        else if (/\/qwhdhub\/api\/mark\//.test(url)) cmccOnRequestHeader();
    }
}


export default async function(ctx){
  CTX=ctx; CMCC_IS_CRON=!!ctx.cron; $request=undefined; $response=undefined;
  const hdrs=h=>{const o={};try{if(h&&h.forEach)h.forEach((v,k)=>{o[k]=v;});}catch(e){}try{Object.keys(h||{}).forEach(k=>{if(typeof h[k]==="string")o[k]=h[k];});}catch(e){}return o;};
  if(ctx.response){
    let text="";try{text=await cmccRace(ctx.response.text(),CMCC_CAPTURE_TIMEOUT_MS,"读响应");}catch(e){}
    $request={url:String(ctx.request&&ctx.request.url||""),headers:hdrs(ctx.request&&ctx.request.headers)};
    $response={headers:hdrs(ctx.response.headers),body:text,status:ctx.response.status};
    if(cmccFeatOn("抓参",true)){try{cmccRewrite();}catch(e){cmccLog("CK 捕获失败："+cmccError(e));}}
    if(text){try{ctx.response.headers.delete("content-length");ctx.response.headers.delete("content-encoding");}catch(e){}return{status:ctx.response.status||200,headers:ctx.response.headers,body:text};}
    return undefined;
  }
  if(ctx.request){
    let text="";try{text=await cmccRace(ctx.request.text(),CMCC_CAPTURE_TIMEOUT_MS,"读请求");}catch(e){}
    $request={url:String(ctx.request.url||""),headers:hdrs(ctx.request.headers),body:text};
    if(cmccFeatOn("抓参",true)){try{cmccRewrite();}catch(e){cmccLog("CK 捕获失败："+cmccError(e));}}
    if(text)return{body:text};
    return undefined;
  }
  let cmccSlot=null;if(ctx.cron){cmccSlot=cmccDueSlot();if(!cmccSlot)return undefined;}
  const lock=cmccAcquireLock();
  if(!lock){
    cmccLog("已有签到任务运行中，跳过本次"+(ctx.cron?"（cron）":"（手动）"));
    if(!ctx.cron)cmccNotify("签到正在运行","上一轮还没结束，稍后再试");
    return undefined;
  }
  if(ctx.cron)cmccMarkAttempt();
  CMCC_DEADLINE_AT=Date.now()+CMCC_TASK_DEADLINE_MS;
  let overallTimedOut=false;
  try{await cmccRace(cmccTask(cmccSlot),CMCC_TASK_DEADLINE_MS+5000,"任务总时限");cmccMarkSlot(cmccSlot);}
  catch(err){const msg=cmccError(err);cmccLog("任务失败："+msg);
    if(/任务总时限超时/.test(msg))overallTimedOut=true;
    if(/CK|登录|会话|sid|风控|模板|App/.test(msg))cmccNotifyFail("CK 已失效，请重新获取",msg+"\n请打开中国移动 App → 我的 → 签到有礼 进入签到页一次");
    else cmccNotifyFail("签到失败",msg.slice(0,160));}
  finally{
    CMCC_DEADLINE_AT=0;
    // 总时限兜底触发说明底层可能还有僵尸在跑：不主动放锁，等锁过期自动接管，防叠跑
    if(!overallTimedOut)cmccReleaseLock(lock);if(cmccSlot&&cmccSlot!=="main")cmccMarkSlot(cmccSlot);
  }
  return undefined;
}
