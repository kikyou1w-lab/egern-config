// 腾讯视频 V力值签到（Egern 版，自己写的接口调用；接口参数参考 MaYIHEI/paperclip 的 tenvideo，MIT 许可证）
// 用法：装模块、开解密信任证书，打开腾讯视频进会员页一次抓 CK（或微信小程序/Safari 登录 v.qq.com）；
// 每天 8:25 自动签到领 V力值。顺序（老板定）：先用已存 CK 签到，成功/已签不刷新；
// 鉴权失败才用 refresh_token 刷新 vusession 后重试一次，刷新也失败才提示重抓，降低风控。
const NAME="腾讯视频",DEF_H=8,DEF_M=25;
const STATE_KEY="txsp_egern_state_v1",DAILY_KEY="txsp_egern_daily_v1",ATTEMPT_KEY="txsp_egern_attempt_v1";
const REFRESH_URL="https://pbaccess.video.qq.com/trpc.anywhere_door.account.Account/Refresh?vplatform=5";
const CHECKIN_URL="https://vip.video.qq.com/rpc/trpc.new_task_system.task_system.TaskSystem/CheckIn?rpc_data=%7B%7D";
const UA="Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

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
function baseHeaders(cookie){return{"Accept":"application/json, text/plain, */*",
  "Accept-Language":"zh-CN,zh;q=0.9","Cookie":cookie,
  "Origin":"https://film.video.qq.com","Referer":"https://film.video.qq.com/","User-Agent":UA};}
async function reqJSON(method,url,cookie,bodyObj){
  const opts={headers:baseHeaders(cookie),timeout:20000,redirect:"follow"};
  let resp;
  if(method==="POST"){opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify(bodyObj||{});
    resp=await CTX.http.post(url,opts);}
  else resp=await CTX.http.get(url,opts);
  const body=await resp.text();let json=null;try{json=JSON.parse(body||"");}catch(e){}
  let setCookie="";try{setCookie=hdr(resp.headers,"set-cookie");}catch(e){}
  return{status:resp.status,json,body:body||"",setCookie};}

// 抓取字段：refresh_token/vusession/vuserid 是刷新登录态必需，旧版漏抓导致 vusession 过期后签到返回 {}
const FIELDS=["vqq_access_token","vqq_openid","vqq_appid","main_login","vdevice_qimei36",
  "vqq_vuserid","v_vuserid","vqq_vusession","v_vusession","vqq_refresh_token","v_t_refresh_token",
  "_qimei_uuid42","_qimei_fingerprint","_qimei_q36","_qimei_h38"];
function hasCore(ck){return !!(ck&&(ck.vqq_refresh_token||ck.v_t_refresh_token)&&(ck.vqq_vuserid||ck.v_vuserid));}
function capture(req){
  const st=load();st.cookies=st.cookies||{};
  const had=hasCore(st.cookies);let dirty=false;
  const m=parseCk(hdr(req&&req.headers,"cookie"));
  FIELDS.forEach(k=>{if(m[k]&&st.cookies[k]!==m[k]){st.cookies[k]=m[k];dirty=true;}});
  if(dirty){st.updatedAt=Date.now();CTX.storage.setJSON(STATE_KEY,st);
    if(!had&&hasCore(st.cookies))notify("CK 获取成功","登录凭证已自动保存，每日自动签到领 V力值");}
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
    {vuid:String(vuid),vusession:vusession,vurefresh:vurefresh});
  const rdata=(rf.json&&(rf.json.data||rf.json))||{};
  if(!rdata.vusession)return rf;
  ck.vqq_vusession=rdata.vusession;ck.v_vusession=rdata.vusession;
  const newRefresh=rdata.vurefresh||rdata.refresh_token;
  if(newRefresh){ck.vqq_refresh_token=newRefresh;ck.v_t_refresh_token=newRefresh;}
  if(rf.setCookie){const sm=parseCk(rf.setCookie.replace(/,(?=[^;,=]+?=)/g,";"));
    FIELDS.forEach(k=>{if(sm[k])ck[k]=sm[k];});}
  st.cookies=ck;st.updatedAt=Date.now();CTX.storage.setJSON(STATE_KEY,st);
  return rf;
}
async function run(){
  const st=load(),ck=st.cookies||{};
  if(!Object.keys(ck).length){
    notify("未获取到 CK","请打开腾讯视频 → 会员页一次，自动获取登录凭证");return;}
  // 1) 先用已存 CK 签到，成功/已签不刷新（老板定，降低风控）
  let res=await reqJSON("GET",CHECKIN_URL,ckLine(ck),null);
  let j=res.json||{},verdict=judge(j);
  // 2) 只有鉴权失败才自动刷新一次再重试
  if(verdict==="auth"){
    const rf=await refresh(st,ck);
    if(!rf){
      notify("CK 不完整","缺刷新凭证（旧版抓的 CK 不够）\n请打开腾讯视频 → 会员页一次重新抓 CK，再点手动版验证");return;}
    if(!(rf.json&&((rf.json.data||rf.json).vusession))){
      notify("刷新登录态失败","自动刷新也失败，请打开腾讯视频会员页一次重新抓 CK，必要时手动签到\n返回："+JSON.stringify(rf.json||{}).slice(0,160));return;}
    res=await reqJSON("GET",CHECKIN_URL,ckLine(ck),null);
    j=res.json||{};verdict=judge(j);
  }
  const s=JSON.stringify(j);
  if(verdict==="ok"){
    const gain="V力值 +"+j.check_in_score;
    notify("签到成功",gain);saveDaily(gain,"签到成功","");
  }else if(verdict==="done"){
    notify("今日已签到","今日已签到");saveDaily("今日已签到","已签到","");
  }else if(verdict==="auth"){
    notify("CK 已失效","自动刷新后仍鉴权失败，请打开腾讯视频会员页一次重新抓 CK\n返回："+s.slice(0,160));
  }else{
    notify("签到失败","可能需滑块验证\n请打开腾讯视频会员页一次，必要时手动签到\n返回："+s.slice(0,160));
  }
}
export default async function(ctx){CTX=ctx;
  if(ctx.request){try{capture(ctx.request);}catch(e){console.log("[腾讯视频] 抓CK异常 "+e);}return undefined;}
  if(ctx.cron&&!cronDue())return undefined;
  try{await run();}catch(e){notify("执行异常",String((e&&e.message)||e));}
  return undefined;}
