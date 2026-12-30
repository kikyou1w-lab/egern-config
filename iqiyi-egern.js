// 爱奇艺成长值/摇一摇（Egern 版，自己写的接口调用）
// VIP 签到服务已下线（2026-04-01），现只查成长值+摇一摇抽奖，收益以接口实际返回为准。
// 用法：装模块、开解密信任证书，打开爱奇艺进会员页一次抓 CK；每天 8:10 自动跑。
const NAME="爱奇艺",DEF_H=8,DEF_M=10;
const STATE_KEY="iqiyi_egern_state_v1",DAILY_KEY="iqiyi_egern_daily_v1",ATTEMPT_KEY="iqiyi_egern_attempt_v1";

let CTX=null;
function hdr(h,n){if(h&&typeof h.get==="function"){try{return String(h.get(n)||"");}catch(e){}}
  const k=Object.keys(h||{});for(let i=0;i<k.length;i++)if(k[i].toLowerCase()===n)return String(h[k[i]]||"");return "";}
function parseCk(s){const m={};String(s||"").split(";").forEach(p=>{const i=p.indexOf("=");if(i>0)m[p.slice(0,i).trim()]=p.slice(i+1).trim();});return m;}
function ckLine(m){return Object.keys(m||{}).filter(k=>m[k]).map(k=>k+"="+m[k]).join("; ");}
function today(){const d=new Date(),z=n=>String(n).padStart(2,"0");return d.getFullYear()+"-"+z(d.getMonth()+1)+"-"+z(d.getDate());}
function signTime(){let h=DEF_H,m=DEF_M;try{const eh=parseInt(CTX.env&&CTX.env["签到小时"],10),em=parseInt(CTX.env&&CTX.env["签到分钟"],10);
  if(eh>=0&&eh<=23)h=eh;if(em>=0&&em<=59)m=em;}catch(e){}return{h,m};}
function saveDaily(gain,status,extra){try{const t=new Date(),z=n=>String(n).padStart(2,"0"),st=signTime();
  CTX.storage.setJSON(DAILY_KEY,{date:today(),gain:gain||"",status:status||"",extra:extra||"",
  signTime:z(st.h)+":"+z(st.m),updatedAt:today()+" "+z(t.getHours())+":"+z(t.getMinutes())});}catch(e){}}
function cronDue(){const st=signTime(),n=new Date();
  if(n.getHours()*60+n.getMinutes()<st.h*60+st.m)return false;
  try{const d=CTX.storage.getJSON(DAILY_KEY);if(d&&d.date===today())return false;}catch(e){}
  try{const a=CTX.storage.getJSON(ATTEMPT_KEY);if(a&&a.ts&&n.getTime()-a.ts<30*60*1000)return false;}catch(e){}
  try{CTX.storage.setJSON(ATTEMPT_KEY,{ts:n.getTime(),date:today()});}catch(e){}
  return true;}
function load(){try{const o=CTX.storage.getJSON(STATE_KEY);return o&&typeof o==="object"?o:{};}catch(e){return {};}}
function notify(t,b){try{CTX.notify({title:NAME+" "+t,body:b||"",sound:true,duration:8});}catch(e){}}
async function getJSON(url,cookie,referer){
  const resp=await CTX.http.get(url,{headers:{"Accept":"application/json, text/plain, */*",
    "Accept-Language":"zh-CN,zh-Hans;q=0.9","Cookie":cookie,"Referer":referer,
    "User-Agent":"Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"},
    timeout:20000,redirect:"follow"});
  const body=await resp.text();let json=null;try{json=JSON.parse(body||"");}catch(e){}
  let setCookie="";try{setCookie=hdr(resp.headers,"set-cookie");}catch(e){}
  return{status:resp.status,json,body:body||"",setCookie};}
const FIELDS=["P00001","P00002","P00003","__dfp","QC005","P00007","P00010"];
// 滚动续期：接住服务端下发的新 Cookie 合并存回（P00001 无专用刷新接口，只能靠下发轮换）
function mergeSetCookie(st,setCookie){
  if(!setCookie)return false;
  const sm=parseCk(String(setCookie).replace(/,(?=[^;,=]+?=)/g,";"));let dirty=false;
  st.cookies=st.cookies||{};
  FIELDS.forEach(k=>{if(sm[k]&&st.cookies[k]!==sm[k]){st.cookies[k]=sm[k];dirty=true;}});
  if(dirty){st.updatedAt=Date.now();CTX.storage.setJSON(STATE_KEY,st);}
  return dirty;
}

function capture(req){
  const url=String((req&&req.url)||"");const st=load();st.cookies=st.cookies||{};
  const had=!!st.cookies.P00001;let dirty=false;
  const m=parseCk(hdr(req&&req.headers,"cookie"));
  ["P00001","P00002","P00003","__dfp","QC005","P00007","P00010"].forEach(k=>{
    if(m[k]&&st.cookies[k]!==m[k]){st.cookies[k]=m[k];dirty=true;}});
  const pm=url.match(/[?&]P00001=([^&]+)/);
  if(pm){const v=decodeURIComponent(pm[1]);if(v&&st.cookies.P00001!==v){st.cookies.P00001=v;dirty=true;}}
  if(dirty){st.updatedAt=Date.now();CTX.storage.setJSON(STATE_KEY,st);
    if(!had&&st.cookies.P00001)notify("CK 获取成功","登录凭证已自动保存，每日自动查成长值+摇一摇");}
}
async function query(st){
  const ck=st.cookies||{},cookie=ckLine(ck),p1=encodeURIComponent(ck.P00001||"");
  const info=await getJSON("https://serv.vip.iqiyi.com/vipgrowth/query.action?P00001="+p1,cookie,"https://vip.iqiyi.com/");
  mergeSetCookie(st,info.setCookie);
  return info;
}
async function run(){
  const st=load(),ck=st.cookies||{};
  if(!ck.P00001){notify("未获取到 CK","请打开爱奇艺 → 会员页一次，自动获取登录凭证");return;}
  // 先用已存 CK 查状态，成功不刷新（老板定，降低风控）
  let info=await query(st);
  if(!info.json||info.json.code!=="A00000"){
    // 失效才保活一次：调用户信息接口接服务端下发的新 Cookie，变了重试
    const before=st.cookies.P00001;
    try{
      const keep=await getJSON("https://passport.iqiyi.com/apis/user/info.action?authcookie="+encodeURIComponent(before),ckLine(st.cookies),"https://vip.iqiyi.com/");
      mergeSetCookie(st,keep.setCookie);
    }catch(e){}
    if(st.cookies.P00001!==before)info=await query(st);
  }
  if(!info.json||info.json.code!=="A00000"){
    notify("登录态失效或风控","自动刷新也失败，接口返回 "+((info.json&&(info.json.code+" "+(info.json.msg||"")))||("HTTP "+info.status))+"\n请打开爱奇艺会员页一次重新抓 CK");return;}
  const cookie=ckLine(st.cookies),p1=encodeURIComponent(st.cookies.P00001);
  const d=info.json.data||{};
  const lines=["VIP等级 "+(d.level??"-")+" · 成长值 "+(d.growthvalue??"-"),
    "今日成长值 +"+(d.todayGrowthValue??0)+(d.deadline?" · 到期 "+d.deadline:"")];
  let gain="成长值 +"+(d.todayGrowthValue??0);
  try{
    const lot=await getJSON("https://act.vip.iqiyi.com/shake-api/lottery?P00001="+p1+"&lotteryType=0&actCode=0k9GkUcjqqj4tne8",cookie,"https://vip.iqiyi.com/");
    mergeSetCookie(st,lot.setCookie);
    const title=(lot.json&&lot.json.data&&lot.json.data.title)||(lot.json&&lot.json.msg)||"无结果";
    lines.push("摇一摇："+title);
    if(lot.json&&lot.json.data&&lot.json.data.title)gain=String(title);
  }catch(e){lines.push("摇一摇：请求失败");}
  notify("今日结果",lines.join("\n"));
  saveDaily(gain,"已完成",lines.join(" · "));
}
export default async function(ctx){CTX=ctx;
  if(ctx.request){try{capture(ctx.request);}catch(e){console.log("[爱奇艺] 抓CK异常 "+e);}return undefined;}
  if(ctx.cron&&!cronDue())return undefined;
  try{await run();}catch(e){notify("执行异常",String((e&&e.message)||e));}
  return undefined;}
