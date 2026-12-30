// 腾讯视频 V力值签到（Egern 版，自己写的接口调用）
// 用法：装模块、开解密信任证书，打开腾讯视频进会员页一次抓 CK；每天 8:25 自动签到领 V力值。
const NAME="腾讯视频",DEF_H=8,DEF_M=25;
const STATE_KEY="txsp_egern_state_v1",DAILY_KEY="txsp_egern_daily_v1",ATTEMPT_KEY="txsp_egern_attempt_v1";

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
  return{status:resp.status,json,body:body||""};}

const FIELDS=["vqq_access_token","vqq_openid","vqq_appid","main_login","vdevice_qimei36","vqq_vuserid","vusession"];
function capture(req){
  const st=load();st.cookies=st.cookies||{};
  const had=FIELDS.slice(0,4).every(k=>st.cookies[k]);let dirty=false;
  const m=parseCk(hdr(req&&req.headers,"cookie"));
  FIELDS.forEach(k=>{if(m[k]&&st.cookies[k]!==m[k]){st.cookies[k]=m[k];dirty=true;}});
  if(dirty){st.updatedAt=Date.now();CTX.storage.setJSON(STATE_KEY,st);
    const now=FIELDS.slice(0,4).every(k=>st.cookies[k]);
    if(!had&&now)notify("CK 获取成功","登录凭证已自动保存，每日自动签到领 V力值");}
}
async function run(){
  const st=load(),ck=st.cookies||{};
  const miss=FIELDS.slice(0,4).filter(k=>!ck[k]);
  if(miss.length){notify("CK 不完整","缺 "+miss.join("、")+"\n请打开腾讯视频 → 会员页一次重新抓 CK");return;}
  const cookie=ckLine(ck);
  try{await getJSON("https://access.video.qq.com/user/auth_refresh",cookie,"https://v.qq.com/");}catch(e){}
  const res=await getJSON("https://vip.video.qq.com/rpc/trpc.new_task_system.task_system.TaskSystem/CheckIn?rpc_data=%7B%7D",cookie,"https://v.qq.com/");
  const s=JSON.stringify(res.json||{});
  const already=/已签到|already|repeat/i.test(s);
  const ok=res.json&&(res.json.ret===0||/check_in|success/i.test(s));
  if(ok||already){
    let gain=already?"今日已签到":"签到成功";
    const vm=s.match(/"?(?:v_?score|score|points?|growth)"?\s*[:=]\s*"?(\d+)/i);
    if(vm&&!already)gain="V力值 +"+vm[1];
    notify(already?"今日已签到":"签到成功",gain);
    saveDaily(gain,already?"已签到":"签到成功","");
  }else{
    notify("未确认签到成功","可能需滑块验证或登录态失效\n请打开腾讯视频会员页一次，必要时手动签到\n返回："+s.slice(0,160));
  }
}
export default async function(ctx){CTX=ctx;
  if(ctx.request){try{capture(ctx.request);}catch(e){console.log("[腾讯视频] 抓CK异常 "+e);}return undefined;}
  if(ctx.cron&&!cronDue())return undefined;
  try{await run();}catch(e){notify("执行异常",String((e&&e.message)||e));}
  return undefined;}
