// 爱奇艺成长值/摇一摇（Egern 版，自己写的接口调用）
// VIP 签到服务已下线（2026-04-01），现只查成长值+摇一摇抽奖，收益以接口实际返回为准。
// 用法：装模块、开解密信任证书，打开爱奇艺进会员页一次抓 CK；每天 8:10 自动跑。
// 2026-12-31 修超时/收尾/节流：单请求限时含读正文、整体截止+硬兜底、
// 今日成功锁与运行锁对 cron/手动全入口生效，失败不写 daily（小组件按 daily 日期判已签）。
const NAME="爱奇艺",DEF_H=8,DEF_M=10;
const STATE_KEY="iqiyi_egern_state_v1",DAILY_KEY="iqiyi_egern_daily_v1",ATTEMPT_KEY="iqiyi_egern_attempt_v1";
// 单请求 12s（含 text）× 最多 4 段串行，整体截止 40s 收缩后续预算，硬兜底 45s 保证收尾，
// 模块 timeout 60s 在其外层，内部先收尾不被 Egern 杀掉。
const REQ_TIMEOUT_MS=12000,OVERALL_MS=40000,HARD_MS=45000,RUN_LOCK_MS=60000,RETRY_MS=30*60*1000;
const MIN_BUDGET_MS=800,LOTTERY_MIN_MS=1500;
const FIELDS=["P00001","P00002","P00003","__dfp","QC005","P00007","P00010"];

function hdr(h,n){if(h&&typeof h.get==="function"){try{return String(h.get(n)||"");}catch(e){}}
  const k=Object.keys(h||{});for(let i=0;i<k.length;i++)if(k[i].toLowerCase()===n)return String(h[k[i]]||"");return "";}
function parseCk(s){const m={};String(s||"").split(";").forEach(p=>{const i=p.indexOf("=");if(i>0)m[p.slice(0,i).trim()]=p.slice(i+1).trim();});return m;}
function ckLine(m){return Object.keys(m||{}).filter(k=>m[k]).map(k=>k+"="+m[k]).join("; ");}
function z2(n){return String(n).padStart(2,"0");}
function today(){const d=new Date();return d.getFullYear()+"-"+z2(d.getMonth()+1)+"-"+z2(d.getDate());}
function signTime(S){let h=DEF_H,m=DEF_M;try{const eh=parseInt(S.ctx.env&&S.ctx.env["签到小时"],10),em=parseInt(S.ctx.env&&S.ctx.env["签到分钟"],10);
  if(eh>=0&&eh<=23)h=eh;if(em>=0&&em<=59)m=em;}catch(e){}return{h,m};}
function sGet(S,key){try{const o=S.ctx.storage.getJSON(key);return o&&typeof o==="object"?o:null;}catch(e){return null;}}
function sSet(S,key,val){try{S.ctx.storage.setJSON(key,val);}catch(e){}}
function notify(S,t,b){try{S.ctx.notify({title:NAME+" "+t,body:b||"",sound:true,duration:8});}catch(e){}}
// 收尾只发一次：硬兜底先发后，迟到的原流程不得再通知/落盘
function finish(S,t,b){if(S.finished)return false;S.finished=true;notify(S,t,b);return true;}
function timeoutError(label){const e=new Error(label+"超时");e.code="TIMEOUT";return e;}
function withTimeout(promise,ms,label){
  if(!(ms>0))return Promise.reject(timeoutError(label));
  let timer=null;
  const guard=new Promise((_,reject)=>{timer=setTimeout(()=>reject(timeoutError(label)),ms);});
  return Promise.race([promise,guard]).then(v=>{clearTimeout(timer);return v;},
    e=>{clearTimeout(timer);throw e;});
}
function successToday(S){const d=sGet(S,DAILY_KEY);
  return d&&d.date===today()&&(d.ok===true||d.status==="已完成")?d:null;}
function saveSuccess(S,gain,extra){const t=new Date(),st=signTime(S);
  sSet(S,DAILY_KEY,{date:today(),gain:gain||"",status:"已完成",ok:true,extra:extra||"",
  signTime:z2(st.h)+":"+z2(st.m),updatedAt:today()+" "+z2(t.getHours())+":"+z2(t.getMinutes())});}
function load(S){return sGet(S,STATE_KEY)||{};}

// cron 是否该跑：到点 + 今日未成功 + 无新鲜运行锁 + 上次 cron 尝试已过 30 分钟节流
function cronDue(S){const st=signTime(S),n=new Date();
  if(n.getHours()*60+n.getMinutes()<st.h*60+st.m)return false;
  if(successToday(S))return false;
  const a=sGet(S,ATTEMPT_KEY);
  if(a&&a.running&&Date.now()-a.ts<RUN_LOCK_MS)return false;
  if(a&&a.lastCronDate===today()&&a.lastCronTs&&Date.now()-a.lastCronTs<RETRY_MS)return false;
  return true;}
// 全入口节流锁（同步查+占，避免并发双跑）：成功锁 / 运行锁 / cron 失败节流
function acquire(S){
  const done=successToday(S);if(done)return{ok:false,blocked:"success",daily:done};
  const a=sGet(S,ATTEMPT_KEY)||{};
  if(a.running&&Date.now()-a.ts<RUN_LOCK_MS)return{ok:false,blocked:"running"};
  if(S.isCron&&a.lastCronDate===today()&&a.lastCronTs&&Date.now()-a.lastCronTs<RETRY_MS)
    return{ok:false,blocked:"throttle"};
  sSet(S,ATTEMPT_KEY,{ts:S.startTs,date:today(),running:true,
    source:S.isCron?"cron":"manual",
    lastCronTs:S.isCron?S.startTs:(a.lastCronTs||0),
    lastCronDate:S.isCron?today():(a.lastCronDate||"")});
  S.acquired=true;return{ok:true};
}
function writeAttempt(S,result,running){
  const a=sGet(S,ATTEMPT_KEY);
  if(!a||a.ts!==S.startTs)return; // 已被新一轮接管，不覆盖
  sSet(S,ATTEMPT_KEY,{ts:S.startTs,date:today(),running:!!running,
    source:S.isCron?"cron":"manual",lastCronTs:a.lastCronTs||0,lastCronDate:a.lastCronDate||"",
    finishedAt:Date.now(),result:result,error:S.error||""});
}
function release(S,result){if(S.acquired)writeAttempt(S,S.hardTimedOut?"timeout":result,false);}

async function getJSON(S,url,cookie,referer,label){
  const budget=Math.min(REQ_TIMEOUT_MS,S.deadline-Date.now());
  if(budget<MIN_BUDGET_MS)throw timeoutError(label+"（整体时间不足）");
  const reqDeadline=Date.now()+budget;
  const resp=await withTimeout((async()=>S.ctx.http.get(url,{headers:{"Accept":"application/json, text/plain, */*",
    "Accept-Language":"zh-CN,zh-Hans;q=0.9","Cookie":cookie,"Referer":referer,
    "User-Agent":"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"},
    timeout:budget,redirect:"follow"}))(),budget,label);
  // 读正文同样限时：只限请求头、正文挂住是原超时根因
  const textBudget=reqDeadline-Date.now();
  if(textBudget<=0)throw timeoutError(label+"读取响应");
  const body=resp&&typeof resp.text==="function"
    ?await withTimeout((async()=>resp.text())(),textBudget,label+"读取响应")
    :String((resp&&resp.body)||"");
  let json=null;try{json=JSON.parse(body||"");}catch(e){}
  let setCookie="";try{setCookie=hdr(resp&&resp.headers,"set-cookie");}catch(e){}
  return{status:resp&&resp.status,json,body:body||"",setCookie};}
// 滚动续期：接住服务端下发的新 Cookie 合并存回（P00001 无专用刷新接口，只能靠下发轮换）
function mergeSetCookie(S,st,setCookie){
  if(!setCookie)return false;
  const sm=parseCk(String(setCookie).replace(/,(?=[^;,=]+?=)/g,";"));let dirty=false;
  st.cookies=st.cookies||{};
  FIELDS.forEach(k=>{if(sm[k]&&st.cookies[k]!==sm[k]){st.cookies[k]=sm[k];dirty=true;}});
  if(dirty){st.updatedAt=Date.now();sSet(S,STATE_KEY,st);}
  return dirty;
}

function capture(S,req){
  const url=String((req&&req.url)||"");const st=load(S);st.cookies=st.cookies||{};
  const had=!!st.cookies.P00001;let dirty=false;
  const m=parseCk(hdr(req&&req.headers,"cookie"));
  FIELDS.forEach(k=>{
    if(m[k]&&st.cookies[k]!==m[k]){st.cookies[k]=m[k];dirty=true;}});
  const pm=url.match(/[?&]P00001=([^&]+)/);
  if(pm){const v=decodeURIComponent(pm[1]);if(v&&st.cookies.P00001!==v){st.cookies.P00001=v;dirty=true;}}
  if(dirty){st.updatedAt=Date.now();sSet(S,STATE_KEY,st);
    if(!had&&st.cookies.P00001)notify(S,"CK 获取成功","登录凭证已自动保存，每日自动查成长值+摇一摇");}
}
async function query(S,st){
  const ck=st.cookies||{},cookie=ckLine(ck),p1=encodeURIComponent(ck.P00001||"");
  const info=await getJSON(S,"https://serv.vip.iqiyi.com/vipgrowth/query.action?P00001="+p1,cookie,"https://vip.iqiyi.com/","查成长值");
  mergeSetCookie(S,st,info.setCookie);
  return info;
}
async function run(S){
  const acq=acquire(S);
  if(!acq.ok){
    if(!S.isCron){
      if(acq.blocked==="success")finish(S,"今日已完成","今天已跑过，不重复摇一摇\n今日获得："+(acq.daily.gain||"已完成")+(acq.daily.extra?"\n"+acq.daily.extra:""));
      else if(acq.blocked==="running")finish(S,"正在运行","上一轮还没跑完，稍等再看结果");
      else finish(S,"稍后再试","刚尝试过，节流中，稍后再试");
    }
    return acq.blocked;
  }
  let result="failed";
  try{
    const st=load(S),ck=st.cookies||{};
    if(!ck.P00001){finish(S,"未获取到 CK","请打开爱奇艺 → 会员页一次，自动获取登录凭证");result="no_ck";return result;}
    // 先用已存 CK 查状态，成功不刷新（老板定，降低风控）
    let info=await query(S,st);
    if(S.finished)return result="aborted";
    if(!info.json||info.json.code!=="A00000"){
      // 失效才保活一次：调用户信息接口接服务端下发的新 Cookie，变了重试；
      // 整体时间不够保活+重试时直接收尾，不硬拖
      const before=st.cookies.P00001;
      if(S.deadline-Date.now()>REQ_TIMEOUT_MS){
        try{
          const keep=await getJSON(S,"https://passport.iqiyi.com/apis/user/info.action?authcookie="+encodeURIComponent(before),ckLine(st.cookies),"https://vip.iqiyi.com/","登录保活");
          mergeSetCookie(S,st,keep.setCookie);
        }catch(e){if(S.finished)return result="aborted";}
        if(S.finished)return result="aborted";
        if(st.cookies.P00001!==before)info=await query(S,st);
        if(S.finished)return result="aborted";
      }
    }
    if(!info.json||info.json.code!=="A00000"){
      finish(S,"登录态失效或风控","自动刷新也失败，接口返回 "+((info.json&&(info.json.code+" "+(info.json.msg||"")))||("HTTP "+info.status))+"\n请打开爱奇艺会员页一次重新抓 CK");
      result="invalid";return result;}
    const cookie=ckLine(st.cookies),p1=encodeURIComponent(st.cookies.P00001);
    const d=info.json.data||{};
    const lines=["VIP等级 "+(d.level??"-")+" · 成长值 "+(d.growthvalue??"-"),
      "今日成长值 +"+(d.todayGrowthValue??0)+(d.deadline?" · 到期 "+d.deadline:"")];
    let gain="成长值 +"+(d.todayGrowthValue??0);
    if(S.deadline-Date.now()<LOTTERY_MIN_MS){
      lines.push("摇一摇：本次时间不足已跳过");
    }else{
      try{
        const lot=await getJSON(S,"https://act.vip.iqiyi.com/shake-api/lottery?P00001="+p1+"&lotteryType=0&actCode=0k9GkUcjqqj4tne8",cookie,"https://vip.iqiyi.com/","摇一摇");
        mergeSetCookie(S,st,lot.setCookie);
        const title=(lot.json&&lot.json.data&&lot.json.data.title)||(lot.json&&lot.json.msg)||"无结果";
        lines.push("摇一摇："+title);
        if(lot.json&&lot.json.data&&lot.json.data.title)gain=String(title);
      }catch(e){lines.push("摇一摇："+(e&&e.code==="TIMEOUT"?"请求超时":"请求失败"));}
    }
    if(S.finished)return result="aborted"; // 硬兜底已收尾，不再落盘冒充成功
    saveSuccess(S,gain,lines.join(" · "));
    result="success";
    finish(S,"今日结果",lines.join("\n"));
    return result;
  }catch(e){
    S.error=String((e&&e.message)||e);
    result=e&&e.code==="TIMEOUT"?"timeout":"failed";
    // 失败不写 daily：小组件按 daily 日期判已签，写了会误报；失败记 attempt 供节流
    finish(S,result==="timeout"?"请求超时":"执行异常",
      S.error+"\n已自动收尾，"+(S.isCron?"30 分钟后自动补跑":"可稍后手动重试"));
    return result;
  }finally{
    release(S,result);
  }
}
export default async function(ctx){
  const S={ctx:ctx,isCron:!!ctx.cron,finished:false,acquired:false,hardTimedOut:false,
    startTs:Date.now(),deadline:Date.now()+OVERALL_MS,error:""};
  if(ctx.request){try{capture(S,ctx.request);}catch(e){console.log("[爱奇艺] 抓CK异常 "+e);}return undefined;}
  if(S.isCron&&!cronDue(S))return undefined;
  try{
    await withTimeout(run(S),HARD_MS,"整体执行");
  }catch(e){
    // 内部硬兜底：先收尾通知再返回，绝不等模块 timeout 杀进程；
    // 原流程迟到时靠 finished 标记不再通知/落盘，运行锁到期自动失效
    S.hardTimedOut=true;S.error=String((e&&e.message)||e);
    if(S.acquired)writeAttempt(S,"timeout",true);
    finish(S,"执行超时",S.error+"\n已自动收尾，"+(S.isCron?"30 分钟后自动补跑":"可稍后手动重试"));
  }
  return undefined;
}
