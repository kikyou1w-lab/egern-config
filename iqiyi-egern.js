// 爱奇艺成长值/抽奖（Egern 版，自己写的接口调用）
// VIP 签到服务已下线（2026-04-01），现查成长值+白金抽奖+抽奖，收益以接口实际返回为准。
// 2027-01-01 真机：摇一摇活动已过期，停掉不再每天刷；iface2 抽奖 app_v 11.6.5 报版本过低，升到当前爱奇艺 17.12.5 量级（上游 Sitoi 仍是 11.6.5）。
// 2027-01-01 修 +0：旧版只摇1次且参数不全、摇前查值当今日获得、结果被小组件截断；
// 现补全参数连摇到次数用完、补白金/抽奖、全部跑完复查今日成长值，原因写进小组件。
// 成长值本身靠观看等任务，上游现行脚本也无自动做成长任务接口，拿不到时如实显示原因。
// 2027-01-01 加等级权益月领：V5 起每月可领 VIP 红包（赠好友用，进我的资产），
// 接口 act.vip.iqiyi.com/level-right/red/gen（上游 iqiyiRed 同款，B000205=本月已领）；
// V7 另每月试 level-right/receive 升级星钻（Sitoi 同款）。每月只领一次、已领静默、
// 失败 6 小时节流且同月只报一次。红包码不保存不通知，只报已领。点播券 2026-09 已停发不做。
// 2027-01-02 修组C：月领结果单独落盘 monthly 字段+小组件单独一行（不再挤进 extra 被截断）；
// 月领通知 pending 落盘、真正弹完才清，后续步骤超时/异常也不丢；抽奖接口报错如实报，不冒充未中奖。
// 用法：装模块、开解密信任证书，打开爱奇艺进会员页一次抓 CK；每天 8:10 自动跑。
// 2026-12-31 修超时/收尾/节流：单请求限时含读正文、整体截止+硬兜底、
// 今日成功锁与运行锁对 cron/手动全入口生效，失败不写 daily（小组件按 daily 日期判已签）。
const NAME="爱奇艺",DEF_H=8,DEF_M=10;
const STATE_KEY="iqiyi_egern_state_v1",DAILY_KEY="iqiyi_egern_daily_v1",ATTEMPT_KEY="iqiyi_egern_attempt_v1",MONTHLY_KEY="iqiyi_egern_monthly_v1";
const MONTHLY_FAIL_MS=6*60*60*1000; // 月领失败节流：6 小时内不重试
// 单请求 10s（含 text），整体截止 90s 收缩后续预算，硬兜底 100s 保证收尾，
// 模块 timeout 120s 在其外层，内部先收尾不被 Egern 杀掉。
const REQ_TIMEOUT_MS=10000,OVERALL_MS=90000,HARD_MS=100000,RUN_LOCK_MS=120000,RETRY_MS=30*60*1000;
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
  return d&&d.date===today()&&d.ver>=3&&(d.ok===true||d.status==="已完成")?d:null;} // ver<3 是旧版记录（摇一摇过期/抽奖版本过低），允许更新后今天重跑一次
function saveSuccess(S,gain,extra,monthly){const t=new Date(),st=signTime(S);
  sSet(S,DAILY_KEY,{date:today(),ver:3,gain:gain||"",status:"已完成",ok:true,extra:extra||"",
  monthly:monthly||"",monthlyAt:monthly?today():"",
  signTime:z2(st.h)+":"+z2(st.m),updatedAt:today()+" "+z2(t.getHours())+":"+z2(t.getMinutes())});}
// 月领短句（小组件单独一行用，不截断）：从长句提炼，失败保留原因
function monthlyShort(txt){const t=String(txt||"");
  if(!t)return "";
  const parts=t.split("\n").map(x=>{
    if(/VIP 红包已领/.test(x))return "月领：VIP红包已领";
    if(/星钻权益已领/.test(x))return "月领：星钻权益已领";
    if(/领取失败/.test(x))return "月领失败："+x.replace(/^等级权益领取失败：/,"").replace(/（已节流.*$/,"");
    return x.replace(/^等级权益：/,"月领：");});
  return parts.join(" · ");}
function monthlyPending(S){const m=sGet(S,MONTHLY_KEY);
  return m&&m.pending?String(m.pending):"";}
// 月领通知真正弹完才清 pending；硬兜底已先收尾(finish 返回 false)时不清，下一轮补报
function clearMonthlyPending(S){const m=sGet(S,MONTHLY_KEY);
  if(m&&m.pending){delete m.pending;sSet(S,MONTHLY_KEY,m);}}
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

async function getJSON(S,url,cookie,referer,label,postBody){
  const budget=Math.min(REQ_TIMEOUT_MS,S.deadline-Date.now());
  if(budget<MIN_BUDGET_MS)throw timeoutError(label+"（整体时间不足）");
  const reqDeadline=Date.now()+budget;
  const headers={"Accept":"application/json, text/plain, */*",
    "Accept-Language":"zh-CN,zh-Hans;q=0.9","Cookie":cookie,"Referer":referer,
    "User-Agent":"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"};
  if(postBody)headers["Content-Type"]="application/x-www-form-urlencoded";
  const opt={headers:headers,timeout:budget,redirect:"follow"};if(postBody)opt.body=postBody;
  const resp=await withTimeout((async()=>postBody?S.ctx.http.post(url,opt):S.ctx.http.get(url,opt))(),budget,label);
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
    if(!had&&st.cookies.P00001)notify(S,"CK 获取成功","登录凭证已自动保存，每日自动查成长值+抽奖");}
}
async function query(S,st){
  const ck=st.cookies||{},cookie=ckLine(ck),p1=encodeURIComponent(ck.P00001||"");
  const info=await getJSON(S,"https://serv.vip.iqiyi.com/vipgrowth/query.action?P00001="+p1,cookie,"https://vip.iqiyi.com/","查成长值");
  mergeSetCookie(S,st,info.setCookie);
  return info;
}

function budgetLeft(S){return S.deadline-Date.now();}
function joinPrizes(a){const m={};a.forEach(x=>{m[x]=(m[x]||0)+1;});
  return Object.keys(m).map(k=>m[k]>1?k+"×"+m[k]:k).join("、");}
// 白金抽奖：先 giveTimes 领次数（浏览x2+预约），再 lotto 最多5次
async function platinum(S,st){
  const gifts=[];let msg="";
  const p1=encodeURIComponent(st.cookies.P00001);
  for(const code of["browseWeb","browseWeb","bookingMovie"]){
    if(budgetLeft(S)<LOTTERY_MIN_MS)break;
    try{await getJSON(S,"https://pcell.iqiyi.com/lotto/giveTimes?actCode=bcf9d354bc9f677c&timesCode="+code+"&P00001="+p1,ckLine(st.cookies),"https://vip.iqiyi.com/","白金领次数");}catch(e){}
    if(S.finished)return{gifts,msg};
  }
  for(let i=0;i<5;i++){
    if(budgetLeft(S)<LOTTERY_MIN_MS){msg="时间不足已跳过";break;}
    try{
      const r=await getJSON(S,"https://pcell.iqiyi.com/lotto/lottery?actCode=bcf9d354bc9f677c&P00001="+p1,ckLine(st.cookies),"https://vip.iqiyi.com/","白金抽奖");
      const g=r.json&&r.json.data&&r.json.data.giftName;
      const code=r.json&&r.json.code;
      if(g&&String(g).indexOf("未中奖")<0)gifts.push(String(g));
      else if(g)msg="未中奖"; // 服务端明确回未中奖才报未中奖
      else{ // 接口报错/无奖品字段：如实报，不冒充未中奖，也不再连刷
        msg="接口报错 "+(code||("HTTP "+r.status))+" "+((r.json&&r.json.msg)||"无奖品信息");
        break;}
    }catch(e){msg=e&&e.code==="TIMEOUT"?"请求超时":"请求失败";break;}
    if(S.finished)break;
  }
  return{gifts,msg};
}
// 抽奖（iface2）：先查剩余次数再抽，须 P00003；缺字段如实跳过
async function draw(S,st){
  const prizes=[];let msg="";
  const ck=st.cookies||{};
  if(!ck.P00003)return{prizes,msg:"缺P00003未抽"};
  const base="app_k=b398b8ccbaeacca840073a7ee9b7e7e6&app_v=17.12.5&platform_id=10&dev_os=15.0.0&dev_ua=FRD-AL10&net_sts=1"+
    "&qyid="+encodeURIComponent(ck.QC005||"")+"&psp_uid="+encodeURIComponent(ck.P00003)+
    "&psp_cki="+encodeURIComponent(ck.P00001)+"&psp_status=3&secure_v=1&secure_p=GPhone";
  try{
    const q=await getJSON(S,"https://iface2.iqiyi.com/aggregate/3.0/lottery_activity?lottery_chance=1&"+base+"&req_sn="+Date.now(),ckLine(ck),"https://vip.iqiyi.com/","查抽奖次数");
    let chance=0;
    if(q.json&&!q.json.code)chance=parseInt(q.json.daysurpluschance,10)||0;
    else msg=(q.json&&((q.json.kv&&q.json.kv.msg)||q.json.errorReason))||"次数查询失败";
    if(!chance&&!msg)msg="抽奖机会不足";
    for(let i=0;i<Math.min(chance,3);i++){
      if(budgetLeft(S)<LOTTERY_MIN_MS)break;
      const r=await getJSON(S,"https://iface2.iqiyi.com/aggregate/3.0/lottery_activity?"+base+"&req_sn="+Date.now(),ckLine(ck),"https://vip.iqiyi.com/","抽奖");
      const award=r.json&&r.json.awardName?String(r.json.awardName):"";
      if(r.json&&!r.json.code&&award&&!/未中奖|谢谢参与/.test(award))prizes.push(award);
      else if(r.json&&!r.json.code&&award)msg="未中奖"; // 服务端明确回未中奖才报
      else{ // 接口报错/无奖品字段：如实报，不冒充未中奖
        msg="接口报错 "+((r.json&&r.json.code)||("HTTP "+r.status))+" "+
          ((r.json&&((r.json.kv&&r.json.kv.msg)||r.json.errorReason||r.json.msg))||"无奖品信息");
        break;}
      if(S.finished)break;
    }
  }catch(e){msg=e&&e.code==="TIMEOUT"?"请求超时":"请求失败";}
  return{prizes,msg};
}
// 等级权益月领：V5+ 每月 VIP 红包（赠好友），V7 另试升级星钻。
// 本月已领（本地记录或服务端 B000205）静默不报；成功报一行；失败 6 小时节流、
// 同月 cron 只报第一次（手动重试仍报结果）。红包码不存不报，只记已领月份。
async function levelRight(S,st,level){
  const d=new Date(),month=d.getFullYear()+"-"+z2(d.getMonth()+1);
  let m=sGet(S,MONTHLY_KEY)||{};
  if(m.month!==month)m={month:month};
  // 上轮月领结果还没弹出去(pending)：本轮先带上补报，不因已领/节流静默丢掉
  const pending=m.pending?String(m.pending):"";
  const lv=Number(level)||0;
  if(lv<5)return{txt:pending};
  const needRed=!m.redDone,needStar=lv>=7&&!m.starDone;
  if(!needRed&&!needStar)return{txt:pending};
  if(m.lastFailTs&&Date.now()-m.lastFailTs<MONTHLY_FAIL_MS)return{txt:pending};
  if(budgetLeft(S)<LOTTERY_MIN_MS)return{txt:pending};
  const p1=encodeURIComponent(st.cookies.P00001),parts=[];
  let failed="";
  if(needRed){
    try{
      const r=await getJSON(S,"https://act.vip.iqiyi.com/level-right/red/gen?fv=b75a9b2a7d208020&P00001="+p1,
        ckLine(st.cookies),"https://vip.iqiyi.com/","领等级红包");
      mergeSetCookie(S,st,r.setCookie);
      const code=r.json&&r.json.code;
      if(code==="A00000"){m.redDone=true;m.redAt=today();parts.push("等级权益：本月 VIP 红包已领（赠好友用，在会员资产里）");}
      else if(code==="B000205"){m.redDone=true;m.redAt=today();parts.push("等级权益：本月 VIP 红包已领（服务端确认，在会员资产里）");} // 本月已领也报一行(只报一次,redDone后静默),2027-01-02老板没看到月领结果
      else failed="VIP红包 "+(code||("HTTP "+r.status))+" "+((r.json&&r.json.msg)||"");
    }catch(e){if(S.finished)return{txt:""};failed="VIP红包 "+((e&&e.message)||"请求失败");}
  }
  if(needStar&&!S.finished&&budgetLeft(S)>=LOTTERY_MIN_MS){
    try{
      const r=await getJSON(S,"https://act.vip.iqiyi.com/level-right/receive",
        ckLine(st.cookies),"https://vip.iqiyi.com/","领星钻权益",
        "code=k8sj74234c683f&P00001="+p1);
      mergeSetCookie(S,st,r.setCookie);
      const code=r.json&&r.json.code,msg=String((r.json&&r.json.msg)||"");
      if(code==="A00000"){m.starDone=true;m.starAt=today();parts.push("等级权益：V7 星钻权益已领"+(msg?"（"+msg+"）":""));}
      else if(/已领|已申请|已升级|重复/.test(msg)){m.starDone=true;m.starAt=today();}
      else failed=(failed?failed+"；":"")+"星钻权益 "+(code||("HTTP "+r.status))+" "+msg;
    }catch(e){if(S.finished)return{txt:""};failed=(failed?failed+"；":"")+"星钻权益 "+((e&&e.message)||"请求失败");}
  }
  if(failed){
    m.lastFailTs=Date.now();m.lastFail=failed;
    const firstFail=!m.failNotified;m.failNotified=true;
    if(firstFail||!S.isCron)parts.push("等级权益领取失败："+failed+"（已节流，稍后自动重试）");
  }else{
    delete m.lastFailTs;delete m.lastFail;
  }
  // 结果先落盘 pending+lastResult 再返回：小组件读 lastResult 单独一行；
  // 通知真正弹完由 run() 清 pending，中途超时/异常下一轮补报，不丢
  const txt=parts.length?parts.join("\n"):pending;
  if(txt){m.pending=txt;m.lastResult=monthlyShort(txt);m.lastResultAt=today();}
  sSet(S,MONTHLY_KEY,m);
  return{txt:txt};
}
async function run(S){
  const acq=acquire(S);
  if(!acq.ok){
    if(!S.isCron){
      if(acq.blocked==="success")finish(S,"今日已完成","今天已跑过，不重复抽奖\n今日获得："+(acq.daily.gain||"已完成")+(acq.daily.monthly?"\n"+acq.daily.monthly:"")+(acq.daily.extra?"\n"+acq.daily.extra:""));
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
    const d0=info.json.data||{};
    const beforeGain=Number(d0.todayGrowthValue)||0;
    const mr=await levelRight(S,st,d0.level);if(S.finished)return result="aborted";
    const pl=await platinum(S,st);if(S.finished)return result="aborted";
    const dr=await draw(S,st);if(S.finished)return result="aborted";
    // 全部跑完复查：今日成长值以复查为准（旧版拿摇前的值，永远可能+0）
    let d=d0;
    if(budgetLeft(S)>=MIN_BUDGET_MS){
      try{const again=await query(S,st);if(again.json&&again.json.code==="A00000")d=again.json.data||d0;}catch(e){}
    }
    if(S.finished)return result="aborted";
    const todayGain=Number(d.todayGrowthValue)||0;
    const platTxt=pl.gifts.length?joinPrizes(pl.gifts):(pl.msg||"结果未知");
    const drawTxt=dr.prizes.length?joinPrizes(dr.prizes):(dr.msg||"结果未知");
    const lotErr=/报错|超时|失败/.test(platTxt+" "+drawTxt);
    const reason=todayGain>0?"":(pl.gifts.length||dr.prizes.length
      ?"抽奖有奖但不加成长值，成长值靠观看等任务"
      :lotErr?"抽奖接口异常，成长值靠观看等任务，今日未做"
      :"抽奖未中，成长值靠观看等任务，今日未做");
    const lines=["VIP等级 "+(d.level??"-")+" · 成长值 "+(d.growthvalue??"-"),
      "今日成长值 +"+todayGain+(d.deadline?" · 到期 "+d.deadline:""),
      "白金抽奖："+platTxt,"抽奖："+drawTxt];
    if(reason)lines.push(reason);
    if(mr.txt)lines.push(mr.txt);
    const prizes=[].concat(pl.gifts,dr.prizes);
    const gain=todayGain>0?"成长值 +"+todayGain:(prizes.length?prizes[0]:"成长值 +0");
    // 月领不挤进 extra（会被小组件单行截断），单独 monthly 字段单独一行显示
    const extra="白金:"+platTxt+" · 抽奖:"+drawTxt+(reason?" · "+reason:"")+
      " · VIP"+(d.level??"-")+" 成长值"+(d.growthvalue??"-")+" 今日+"+todayGain;
    if(S.finished)return result="aborted"; // 硬兜底已收尾，不再落盘冒充成功，月领 pending 留待补报
    saveSuccess(S,gain,extra,monthlyShort(mr.txt));
    result="success";
    if(finish(S,"今日结果",lines.join("\n")))clearMonthlyPending(S);
    return result;
  }catch(e){
    S.error=String((e&&e.message)||e);
    result=e&&e.code==="TIMEOUT"?"timeout":"failed";
    // 失败不写 daily：小组件按 daily 日期判已签，写了会误报；失败记 attempt 供节流
    const pend=monthlyPending(S);
    if(finish(S,result==="timeout"?"请求超时":"执行异常",
      S.error+(pend?"\n"+pend:"")+"\n已自动收尾，"+(S.isCron?"30 分钟后自动补跑":"可稍后手动重试")))
      clearMonthlyPending(S);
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
