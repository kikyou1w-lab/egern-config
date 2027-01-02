// 腾讯视频 V力值签到（Egern 版，自己写的接口调用；接口参数参考 MaYIHEI/paperclip 的 tenvideo，MIT 许可证）
// 用法：装模块、开解密信任证书，用微信「腾讯视频」小程序或 Safari 登录 v.qq.com 进会员页一次抓 CK
// （上游 Paperclip tenvideo 同款抓法：只认 pbaccess 整段 Cookie，App 里抓的可能不被刷新接口认）；
// 抓到后立刻试签验证，验证通过才报 CK 获取成功（2027-01-01：旧版没验证就报成功，09:30 报成功 09:56 刷新仍返回空）。
// 每天 8:25 自动签到领 V力值。顺序（老板定）：先用已存 CK 签到，成功/已签不刷新；
// 鉴权失败才用 refresh_token 刷新 vusession 后重试一次，刷新也失败才提示重抓，降低风控。
const NAME="腾讯视频",DEF_H=8,DEF_M=25;
const STATE_KEY="txsp_egern_state_v1",DAILY_KEY="txsp_egern_daily_v1",ATTEMPT_KEY="txsp_egern_attempt_v1",NOTIFY_KEY="txsp_egern_notify_v1",SUCCESS_NOTIFY_KEY="txsp_egern_success_notify_v1",FAIL_KEY="txsp_egern_fail_v1";
// 2027-01-02 修组C：已签不覆盖今日 V力值；失败原因落盘 FAIL_KEY，小组件单独一行可见，成功后清除。
const REFRESH_URL="https://pbaccess.video.qq.com/trpc.anywhere_door.account.Account/Refresh?vplatform=5";
const CHECKIN_URL="https://vip.video.qq.com/rpc/trpc.new_task_system.task_system.TaskSystem/CheckIn?rpc_data=%7B%7D";
const UA="Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

let CTX=null;
function hdr(h,n){if(h&&typeof h.get==="function"){try{return String(h.get(n)||"");}catch(e){}}
  const k=Object.keys(h||{});for(let i=0;i<k.length;i++)if(k[i].toLowerCase()===n)return String(h[k[i]]||"");return "";}
function parseCk(s){const m={};String(s||"").split(";").forEach(p=>{const i=p.indexOf("=");if(i>0)m[p.slice(0,i).trim()]=p.slice(i+1).trim();});return m;}
function ckLine(m){return Object.keys(m||{}).filter(k=>m[k]).map(k=>k+"="+m[k]).join("; ");}
function today(){const d=new Date(),z=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+z(d.getMonth()+1)+"-"+z(d.getDate());}
function signTime(){let h=DEF_H,m=DEF_M;try{const eh=parseInt(CTX.env&&CTX.env["签到小时"],10),em=parseInt(CTX.env&&CTX.env["签到分钟"],10);
  if(eh>=0&&eh<=23)h=eh;if(em>=0&&em<=59)m=em;}catch(e){}return{h,m};}
function saveDaily(gain,status,extra){try{const t=new Date(),z=n=>String(n).padStart(2,"0"),st=signTime();
  // 已签/通用文案不覆盖今日已拿到的 V力值（抓CK试签、手动重跑都会再报已签）
  let g=gain||"";
  try{const old=CTX.storage.getJSON(DAILY_KEY);
    if(old&&old.date===today()&&/V力值\s*\+\d/.test(old.gain||"")&&!/V力值\s*\+\d/.test(g))g=old.gain;}catch(e){}
  CTX.storage.setJSON(DAILY_KEY,{date:today(),gain:g,status:status||"",extra:extra||"",ts:Date.now(),
  signTime:z(st.h)+":"+z(st.m),updatedAt:today()+" "+z(t.getHours())+":"+z(t.getMinutes())});}catch(e){}}
// 失败原因落盘（不写 daily，不误报已签）：小组件读 FAIL_KEY 单独一行显示
function saveFail(title,reason){try{
  const short=String(reason||title||"失败").split("\n").filter(x=>x.trim()).slice(0,2).join(" ").slice(0,120);
  CTX.storage.setJSON(FAIL_KEY,{date:today(),ts:Date.now(),title:title||"签到失败",reason:short});}catch(e){}}
function clearFail(){try{CTX.storage.setJSON(FAIL_KEY,{});}catch(e){}}
function failResult(r){saveFail(r.title,r.diagText?r.title+" "+r.diagText:r.body);return r;}
function cronDue(){const st=signTime(),n=new Date();
  if(n.getHours()*60+n.getMinutes()<st.h*60+st.m)return false;
  try{const d=CTX.storage.getJSON(DAILY_KEY);if(d&&d.date===today())return false;}catch(e){}
  try{const a=CTX.storage.getJSON(ATTEMPT_KEY);if(a&&a.ts&&n.getTime()-a.ts<30*60*1000)return false;}catch(e){}
  try{CTX.storage.setJSON(ATTEMPT_KEY,{ts:n.getTime(),date:today()});}catch(e){}
  return true;}
function load(){try{const o=CTX.storage.getJSON(STATE_KEY);return o&&typeof o==="object"?o:{};}catch(e){return {};}}
function notify(t,b){try{CTX.notify({title:NAME+" "+t,body:b||"",sound:true,duration:8});}catch(e){}}
let IS_CRON=false;
// 失败提示节流真正生效(2027-01-01): 同一失败签名30分钟内只弹1次(手动/cron/抓取验证都算,
// 旧版手动绕过节流,09:56手动跑又弹了一条);cron 另加每天最多1次。成功后清节流记录。
// 鉴权失败后 cron 退避6小时再试, 不再30分钟一轮反复刷失效CK。
function notifyFail(t,b,sigOverride){const sig=sigOverride||(t+"|"+String(b||"").slice(0,60)),now=Date.now();let rec=null;
  try{rec=CTX.storage.getJSON(NOTIFY_KEY);}catch(e){}
  if(rec&&rec.sig===sig&&now-(rec.ts||0)<30*60*1000)return;
  if(IS_CRON&&rec&&rec.date===today())return;
  try{CTX.storage.setJSON(NOTIFY_KEY,{sig:sig,ts:now,date:today()});}catch(e){}
  notify(t,b);}
// 成功通知节流(2027-01-01): 并行抓取都验证通过时连弹两次(10:08 V力值+5/今日已签到)。
// 同一 CK 签名10分钟内只弹1次;记录单独存,clearFailState 清失败节流不会把它清掉。
// 先写记录再弹,后到的并行入口读到记录直接静默。
function notifySuccessOnce(tid,body){const now=Date.now();let rec=null;
  try{rec=CTX.storage.getJSON(SUCCESS_NOTIFY_KEY);}catch(e){}
  if(rec&&rec.tid===tid&&now-(rec.ts||0)<10*60*1000)return false;
  try{CTX.storage.setJSON(SUCCESS_NOTIFY_KEY,{tid:tid,ts:now});}catch(e){}
  notify("CK 获取成功","登录凭证已验证可用，"+body);return true;}
function clearFailState(){try{CTX.storage.setJSON(NOTIFY_KEY,{});}catch(e){}
  try{CTX.storage.setJSON(ATTEMPT_KEY,{ts:0,date:today()});}catch(e){}}
function authBackoff(){try{CTX.storage.setJSON(ATTEMPT_KEY,{ts:Date.now()+5.5*3600*1000,date:today()});}catch(e){}}
function baseHeaders(cookie){return{"Accept":"application/json, text/plain, */*",
  "Accept-Language":"zh-CN,zh;q=0.9","Cookie":cookie,
  "Origin":"https://film.video.qq.com","Referer":"https://film.video.qq.com/","User-Agent":UA};}
async function reqJSON(method,url,cookie,bodyObj){
  const opts={headers:baseHeaders(cookie),timeout:20000,redirect:"follow"};
  let resp,body;
  const _r=await Promise.race([(async()=>{let r;
    if(method==="POST"){opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(bodyObj||{});
      r=await CTX.http.post(url,opts);}
    else r=await CTX.http.get(url,opts);
    return {r,b:await r.text()};})(),
    new Promise((_,rej)=>setTimeout(()=>rej(new Error("请求超时")),15000))]);
  resp=_r.r;body=_r.b;let json=null;try{json=JSON.parse(body||"");}catch(e){}
  let setCookie="";try{const h=resp.headers;setCookie=(h&&typeof h.getAll==="function")?h.getAll("set-cookie").join("; "):hdr(h,"set-cookie");}catch(e){}
  return{status:resp.status,json,body:body||"",setCookie};}

// 抓取字段：refresh_token/vusession/vuserid 是刷新登录态必需，旧版漏抓导致 vusession 过期后签到返回 {}
const FIELDS=["vqq_access_token","vqq_openid","vqq_appid","main_login","vdevice_qimei36",
  "vqq_vuserid","v_vuserid","vqq_vusession","v_vusession","vqq_refresh_token","v_t_refresh_token",
  "_qimei_uuid42","_qimei_fingerprint","_qimei_q36","_qimei_h38"];
function hasCore(ck){return !!(ck&&(ck.vqq_refresh_token||ck.v_t_refresh_token)&&(ck.vqq_vuserid||ck.v_vuserid));}
function hasFull(ck){return hasCore(ck)&&!!(ck.vqq_vusession||ck.v_vusession);}
function tokenId(ck){const t=String(ck.vqq_refresh_token||ck.v_t_refresh_token||"");
  let h=0;for(let i=0;i<t.length;i++)h=((h<<5)-h+t.charCodeAt(i))|0;return t.length+":"+h;}
const REGRAB="请用微信「腾讯视频」小程序或 Safari 登录 v.qq.com 进会员页一次重抓 CK（App 里抓的可能不被刷新接口认）";
// 抓取(2027-01-01 重写): 只认 pbaccess 单条请求的整段 Cookie(上游同款),不再四域名合并覆盖——
// 旧版 vip/access/v.qq.com 的请求会把旧值盖回、或新旧字段拼成一套,报了成功刷新却返回空。
// 字段必须同条齐全: refresh_token+vuserid+vusession,缺一不存不报成功。
// 存下后立刻试签验证,验证通过才报 CK 获取成功;同一坏 CK 30分钟内不重复验证不重复弹。
async function capture(req){
  if(!/^https:\/\/pbaccess\.video\.qq\.com\//.test(String((req&&req.url)||"")))return;
  const m=parseCk(hdr(req&&req.headers,"cookie"));
  if(!Object.keys(m).length)return;
  const st=load(),old=st.cookies||{};
  if(st.verified&&hasFull(old)&&!st.needRecapture)return; // 已验证可用:抓一次就够,不再抓不覆盖(老板定)
  if(!hasFull(m)){
    if(st.needRecapture||!hasFull(old)){
      let last=0;try{last=Number(CTX.storage.get("txsp_cap_hint_ts")||0);}catch(e){}
      if(Date.now()-last>10*60*1000){try{CTX.storage.set("txsp_cap_hint_ts",String(Date.now()));}catch(e){}
        const miss=[];if(!(m.vqq_refresh_token||m.v_t_refresh_token))miss.push("refresh_token");
        if(!(m.vqq_vuserid||m.v_vuserid))miss.push("vuserid");
        if(!(m.vqq_vusession||m.v_vusession))miss.push("vusession");
        notify("抓到请求但凭证不全","缺 "+miss.join("/")+"\n"+REGRAB);}}
    return;}
  const tid=tokenId(m);
  if(st.lastVerifyFail&&st.lastVerifyFail.tid===tid&&Date.now()-st.lastVerifyFail.ts<30*60*1000)return;
  // 并行防重(2027-01-01): 进小程序时多条 pbaccess 请求并行触发,旧版都读到未验证状态,
  // 各自试签各弹一次成功。验证前同步占位(claim),后到的并行入口直接静默不重复验证;
  // 已验证可用(同签名)同样静默。占位90秒过期,验证卡死也不会永久挡住重抓。
  if(st.verified&&st.verifiedTid===tid&&!st.needRecapture)return;
  if(st.verifyClaim&&Date.now()-(st.verifyClaim.ts||0)<90*1000)return;
  st.cookies=m;st.full=true;st.verified=false;st.needRecapture=true;st.updatedAt=Date.now();
  st.verifyClaim={tid:tid,ts:Date.now()};
  CTX.storage.setJSON(STATE_KEY,st);
  const r=await runInternal();
  const st2=load();delete st2.verifyClaim;
  if(r.ok){
    const already=st2.verified&&st2.verifiedTid===tid&&!st2.needRecapture;
    st2.verified=true;st2.verifiedTid=tid;st2.verifiedAt=Date.now();st2.needRecapture=false;delete st2.lastVerifyFail;
    CTX.storage.setJSON(STATE_KEY,st2);clearFailState();
    if(!already)notifySuccessOnce(tid,r.body);
  }else{
    st2.verified=false;st2.needRecapture=true;
    st2.lastVerifyFail={tid:tid,ts:Date.now()};
    CTX.storage.setJSON(STATE_KEY,st2);authBackoff();
    notifyFail("CK 验证未通过","抓到的凭证试签没通过，不算抓成功\n"+REGRAB+"\n"+(r.diagText||r.body||""),"auth:"+tid);
  }
}
function markRecapture(st){try{st.needRecapture=true;CTX.storage.setJSON(STATE_KEY,st);}catch(e){}}
function diag(rf,ck){
  const j=(rf&&rf.json)||{},keys=Object.keys(j);
  const miss=[];if(!(ck.vqq_refresh_token||ck.v_t_refresh_token))miss.push("refresh_token");
  if(!(ck.vqq_vuserid||ck.v_vuserid))miss.push("vuserid");
  if(!(ck.vqq_vusession||ck.v_vusession))miss.push("vusession");
  return "HTTP "+(rf?rf.status:"无")+"，返回字段:"+(keys.length?keys.join(","):"空{}")+
    (j.ret!=null?"，ret="+j.ret:"")+((j.err_msg||j.msg)?"，"+(j.err_msg||j.msg):"")+
    "，CK字段:"+(miss.length?"缺"+miss.join("/"):"齐全")+
    "，响应长度:"+((rf&&rf.body)?rf.body.length:0);
}
function judge(j){
  if(j&&j.ret===0&&j.check_in_score!=null)return"ok";
  if(j&&(j.ret===-2002||/已签|already/i.test(j.err_msg||"")))return"done";
  const s=JSON.stringify(j||{});
  if(!j||!Object.keys(j).length||/not login|登录|token|auth|-1009|-10001/i.test(s))return"auth";
  return"fail";
}
async function refresh(st,ck){
  const vuid=ck.vqq_vuserid||ck.v_vuserid||"";
  const vusession=ck.vqq_vusession||ck.v_vusession||"";
  const vurefresh=ck.vqq_refresh_token||ck.v_t_refresh_token||"";
  if(!vurefresh||!vuid)return null;
  const rf=await reqJSON("POST",REFRESH_URL,ckLine(ck),
    {vuid:Number(vuid)||vuid,vusession:vusession,vurefresh:vurefresh});
  const rdata=(rf.json&&(rf.json.data||rf.json))||{};
  if(!rdata.vusession&&rf.setCookie){const sm0=parseCk(rf.setCookie.replace(/,(?=[^;,=]+?=)/g,";"));
    if(sm0.vqq_vusession||sm0.v_vusession)rdata.vusession=sm0.vqq_vusession||sm0.v_vusession;}
  if(!rdata.vusession)return rf;
  ck.vqq_vusession=rdata.vusession;ck.v_vusession=rdata.vusession;
  const newRefresh=rdata.vurefresh||rdata.refresh_token;
  if(newRefresh){ck.vqq_refresh_token=newRefresh;ck.v_t_refresh_token=newRefresh;}
  if(rf.setCookie){const sm=parseCk(rf.setCookie.replace(/,(?=[^;,=]+?=)/g,";"));
    FIELDS.forEach(k=>{if(sm[k])ck[k]=sm[k];});}
  st.cookies=ck;st.updatedAt=Date.now();CTX.storage.setJSON(STATE_KEY,st);
  return rf;
}
async function runInternal(){
  const st=load(),ck=st.cookies||{};
  if(!Object.keys(ck).length){
    return failResult({ok:false,verdict:"nock",title:"未获取到 CK",body:REGRAB});}
  // 1) 先用已存 CK 签到，成功/已签不刷新（老板定，降低风控）
  let res=await reqJSON("GET",CHECKIN_URL,ckLine(ck),null);
  let j=res.json||{},verdict=judge(j);
  // 2) 只有鉴权失败才自动刷新一次再重试
  if(verdict==="auth"){
    const rf=await refresh(st,ck);
    if(!rf){
      markRecapture(st);authBackoff();
      return failResult({ok:false,verdict:"auth",title:"CK 不完整",diagText:diag(null,ck),
        body:"缺刷新凭证（旧版抓的 CK 不够）\n"+REGRAB+"\n"+diag(null,ck)});}
    if(!(rf.json&&((rf.json.data||rf.json).vusession))){
      markRecapture(st);authBackoff();
      return failResult({ok:false,verdict:"auth",title:"刷新登录态失败",diagText:diag(rf,ck),
        body:"自动刷新也失败，"+REGRAB+"\n"+diag(rf,ck)+"\n返回："+JSON.stringify(rf.json||{}).slice(0,160)});}
    res=await reqJSON("GET",CHECKIN_URL,ckLine(ck),null);
    j=res.json||{};verdict=judge(j);
  }
  const str=JSON.stringify(j);
  if(verdict==="ok"){
    const gain="V力值 +"+j.check_in_score;
    saveDaily(gain,"签到成功","");clearFail();
    return{ok:true,verdict:verdict,title:"签到成功",body:gain};
  }
  if(verdict==="done"){
    // 已签响应若带分用它；否则保留今日已存 V力值，不被「今日已签到」覆盖
    let gain=j.check_in_score!=null?"V力值 +"+j.check_in_score:"今日已签到";
    try{const old=CTX.storage.getJSON(DAILY_KEY);
      if(gain==="今日已签到"&&old&&old.date===today()&&/V力值\s*\+\d/.test(old.gain||""))gain=old.gain;}catch(e){}
    saveDaily(gain,"已签到","");clearFail();
    return{ok:true,verdict:verdict,title:"今日已签到",body:gain==="今日已签到"?gain:"今日已签到（"+gain+"）"};
  }
  if(verdict==="auth"){
    markRecapture(st);authBackoff();
    return failResult({ok:false,verdict:verdict,title:"CK 已失效",diagText:diag(res,ck),
      body:"自动刷新后仍鉴权失败，"+REGRAB+"\n"+diag(res,ck)+"\n返回："+str.slice(0,160)});
  }
  return failResult({ok:false,verdict:verdict,title:"签到失败",diagText:diag(res,ck),
    body:"可能需滑块验证\n"+REGRAB+"\n"+diag(res,ck)+"\n返回："+str.slice(0,160)});
}
const RUN_LOCK_KEY="txsp_egern_run_lock_v1";
function acquireRunLock(){const now=Date.now();
  try{const cur=CTX.storage.getJSON(RUN_LOCK_KEY);
    if(cur&&cur.ts&&now-cur.ts<150000)return "";
    const token=now+"-"+Math.random().toString(36).slice(2,10);
    CTX.storage.setJSON(RUN_LOCK_KEY,{ts:now,token});return token;}catch(e){return "nolock-"+now;}}
function releaseRunLock(token){if(!token)return;
  try{const cur=CTX.storage.getJSON(RUN_LOCK_KEY);
    if(cur&&cur.token===token)CTX.storage.setJSON(RUN_LOCK_KEY,{ts:0,token:""});}catch(e){}}
async function run(){
  const r=await runInternal();
  if(r.ok){
    const st=load();st.verified=true;st.verifiedTid=tokenId(st.cookies||{});st.verifiedAt=Date.now();st.needRecapture=false;delete st.lastVerifyFail;delete st.verifyClaim;
    CTX.storage.setJSON(STATE_KEY,st);clearFailState();
    notify(r.title,r.body);
  }else notifyFail(r.title,r.body,r.verdict==="auth"?"auth:"+tokenId((load().cookies)||{}):null);
}
export default async function(ctx){CTX=ctx;IS_CRON=!!ctx.cron;
  if(ctx.request){try{await capture(ctx.request);}catch(e){saveFail("抓CK验证异常",String((e&&e.message)||e));console.log("[腾讯视频] 抓CK异常 "+e);}return undefined;}
  if(ctx.cron&&!cronDue())return undefined;
  const lock=acquireRunLock(); // 全入口运行锁:每分钟cron+手动不叠跑
  if(!lock){console.log("[腾讯视频] 已有签到在跑,跳过");if(!ctx.cron)notify("正在运行","上一轮还没结束,稍后再试");return undefined;}
  try{await run();}catch(e){saveFail("执行异常",String((e&&e.message)||e));notifyFail("执行异常",String((e&&e.message)||e));}
  finally{releaseRunLock(lock);}
  return undefined;}
