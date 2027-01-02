// Paperclip 签到合集 · Egern 运行器
// 原脚本: MaYIHEI/paperclip (MIT License), 运行时从原仓库拉取原样执行, 本文件只做环境垫片:
// Surge 全局 ($httpClient/$persistentStore/$notification/$done/$request/$response/$argument)
// -> Egern ctx (http/storage/notify/request/response/env)。
// 开关: 模块环境变量里每个脚本一项 (键=英文名), 默认开; 填 # 或 0 或 off 关掉 (定时/手动/抓取都不跑)。
// 硬关 (旧开关填1也不跑, 只有 合集重开_<英文名>=1 才启用): cmcc 中国移动/qqmusic QQ音乐/
//   pinduoduo 拼多多/tenvideo 腾讯视频 (与老板现有七模块重复, 合集版不再重复跑)、
//   laifen 徕芬 (原脚本先刷新后签到, 不合老板CK规则, 2027-01-01拍板硬关)。
// 默认关 (填 1 或开才启用): sgcc 网上国网/agentrouter (要填账号密码)、
//   huisheng 惠省 (381KB 混淆+美团指纹重放, 未审完, 待老板拍板)。
// merge: true=统一汇总通知(默认), false=各脚本自己弹。汇总时间: 环境变量 汇总小时/汇总分钟, 默认 11:30。
// CK 自动刷新核对 (2026-12-30): 原脚本自带续期的有 拼多多(galilei refresh)/QQ音乐(refresh_key)/
//   腾讯视频(pbaccess Refresh)/徕芬(refreshToken)/联通(token_online 失效续登) 及顺丰/听听FM/味多美/爱康
//   用长效根凭据现换会话; 其余无刷新接口, 失效标记待重抓 (见下方 CK 规则)。
// 顺序说明: 合集脚本运行时从原仓库拉取原样执行, 内部先刷新还是先签到由原脚本决定, 运行器不改顺序;
//   拼多多/QQ音乐/腾讯/徕芬原脚本是先刷新后签到, 联通是失效才续登。老板现有七模块已改先签到后刷新。
// CK 规则 (老板定): 抓到 CK 后抓取直接跳过、不覆盖、不弹通知; 签到判定 CK 失效时标记待重抓并通知,
//   之后下一次抓取才允许覆盖保存新 CK, 抓到后清除标记。手动强制重抓: 环境变量 重抓_<英文名> 填 1。
// 原始定时器在模块加载时捕获: 上一轮收尾会把全局 setTimeout 换成封死版,
// 若上下文复用, 下一轮再捕获就会拿到封死版导致预算定时器永不触发。
// 2027-01-01 二次根因: finish 后没还原全局定时器, 上下文复用时下一轮捕获到的
// ORIG 是上一轮已封死的包装器, 预算定时器永不触发, 整轮挂到模块 timeout 强杀
// (网易云 13:05 起 13:09 超时=240秒整)。捕获时先解包到真原始定时器, 收尾再还原。
const _unwrapTimer=f=>{ let g=f; while(g&&g.__pcOrig) g=g.__pcOrig; return g; };
const ORIG_SET_TIMEOUT=_unwrapTimer(globalThis.setTimeout),ORIG_CLEAR_TIMEOUT=_unwrapTimer(globalThis.clearTimeout);
const ORIG_SET_INTERVAL=_unwrapTimer(globalThis.setInterval),ORIG_CLEAR_INTERVAL=_unwrapTimer(globalThis.clearInterval);
const RUNNER_VER='20270102i';
const REGISTRY = {"签到汇总": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "summary"}, "123网盘社区签到": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "merge", "kind": "checkin"}, "AgentRouter 签到": {"key": "agentrouter", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/agentrouter/agentrouter.js", "arg": "merge", "kind": "checkin"}, "百度网盘成长值签到": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "merge", "kind": "checkin"}, "北京华联签到": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "merge", "kind": "checkin"}, "高德地图签到": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "merge", "kind": "checkin"}, "哈啰签到": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "merge", "kind": "checkin"}, "爱康签到": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "merge", "kind": "checkin"}, "海底捞签到": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "merge", "kind": "checkin"}, "惠省红包墙领券": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.js", "arg": "merge", "kind": "checkin"}, "徕芬签到": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "merge", "kind": "checkin"}, "灵狐灵购签到": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "merge", "kind": "checkin"}, "林里签到": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "merge", "kind": "checkin"}, "龙德广场签到": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "merge", "kind": "checkin"}, "龙湖天街签到": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "merge", "kind": "checkin"}, "龙湖天街 App 签到": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "merge", "kind": "checkin"}, "名创优品签到": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "merge", "kind": "checkin"}, "米游社签到": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.js", "arg": "merge", "kind": "checkin"}, "NodeSeek 签到": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.js", "arg": "merge", "kind": "checkin"}, "泡泡玛特签到": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐每日任务": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐定时金币": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐红包雨": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "扫描全能王抽奖": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.js", "arg": "merge", "kind": "checkin"}, "什么值得买签到": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "merge", "kind": "checkin"}, "拼多多签到": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "merge", "kind": "checkin"}, "中国联通签到": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "merge", "kind": "checkin"}, "顺丰速运签到": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "merge", "kind": "checkin"}, "腾讯视频签到": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "merge", "kind": "checkin"}, "听听FM 签到": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "merge", "kind": "checkin"}, "途虎养车签到": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "merge", "kind": "checkin"}, "万达电影签到": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.js", "arg": "merge", "kind": "checkin"}, "网上国网签到": {"key": "sgcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sgcc/sgcc.js", "arg": "merge", "kind": "checkin"}, "网易云签到": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "merge", "kind": "checkin"}, "微博超话签到": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.js", "arg": "merge", "kind": "checkin"}, "味多美签到": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "merge", "kind": "checkin"}, "WPS 签到与福利": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.js", "arg": "merge", "kind": "checkin"}, "小黑盒签到": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "merge", "kind": "checkin"}, "小米抽奖签到": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "merge", "kind": "checkin"}, "小米商城签到": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.js", "arg": "merge", "kind": "checkin"}, "小米有品签到": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "merge", "kind": "checkin"}, "一点万象签到": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.js", "arg": "merge", "kind": "checkin"}, "影视飓风签到": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "merge", "kind": "checkin"}, "中国移动签到": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "merge", "kind": "checkin"}, "追觅签到": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "merge", "kind": "checkin"}, "签到战报": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "report"}, "123网盘社区签到·手动": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "merge", "kind": "manual"}, "AgentRouter 签到·手动": {"key": "agentrouter", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/agentrouter/agentrouter.js", "arg": "merge", "kind": "manual"}, "百度网盘成长值签到·手动": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "merge", "kind": "manual"}, "北京华联签到·手动": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "merge", "kind": "manual"}, "高德地图签到·手动": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "merge", "kind": "manual"}, "哈啰签到·手动": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "merge", "kind": "manual"}, "爱康签到·手动": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "merge", "kind": "manual"}, "海底捞签到·手动": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "merge", "kind": "manual"}, "惠省红包墙领券·手动": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.js", "arg": "merge", "kind": "manual"}, "徕芬签到·手动": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "merge", "kind": "manual"}, "灵狐灵购签到·手动": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "merge", "kind": "manual"}, "林里签到·手动": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "merge", "kind": "manual"}, "龙德广场签到·手动": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "merge", "kind": "manual"}, "龙湖天街签到·手动": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "merge", "kind": "manual"}, "龙湖天街 App 签到·手动": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "merge", "kind": "manual"}, "名创优品签到·手动": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "merge", "kind": "manual"}, "米游社签到·手动": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.js", "arg": "merge", "kind": "manual"}, "NodeSeek 签到·手动": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.js", "arg": "merge", "kind": "manual"}, "泡泡玛特签到·手动": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "merge", "kind": "manual"}, "QQ 音乐·手动": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "manual"}, "扫描全能王抽奖·手动": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.js", "arg": "merge", "kind": "manual"}, "什么值得买签到·手动": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "merge", "kind": "manual"}, "拼多多签到·手动": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "merge", "kind": "manual"}, "中国联通签到·手动": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "merge", "kind": "manual"}, "顺丰速运签到·手动": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "merge", "kind": "manual"}, "腾讯视频签到·手动": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "merge", "kind": "manual"}, "听听FM 签到·手动": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "merge", "kind": "manual"}, "途虎养车签到·手动": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "merge", "kind": "manual"}, "万达电影签到·手动": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.js", "arg": "merge", "kind": "manual"}, "网上国网签到·手动": {"key": "sgcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sgcc/sgcc.js", "arg": "merge", "kind": "manual"}, "网易云签到·手动": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "merge", "kind": "manual"}, "微博超话签到·手动": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.js", "arg": "merge", "kind": "manual"}, "味多美签到·手动": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "merge", "kind": "manual"}, "WPS 签到与福利·手动": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.js", "arg": "merge", "kind": "manual"}, "小黑盒签到·手动": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "merge", "kind": "manual"}, "小米抽奖签到·手动": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "merge", "kind": "manual"}, "小米商城签到·手动": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.js", "arg": "merge", "kind": "manual"}, "小米有品签到·手动": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "merge", "kind": "manual"}, "一点万象签到·手动": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.js", "arg": "merge", "kind": "manual"}, "影视飓风签到·手动": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "merge", "kind": "manual"}, "中国移动签到·手动": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "merge", "kind": "manual"}, "追觅签到·手动": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "merge", "kind": "manual"}, "签到汇总·手动": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "summary_manual"}, "Paperclip签到汇总": {"key": "summary", "url": "", "arg": "", "kind": "widget"}, "微博超话 Cookie": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.cookie.js", "arg": "", "kind": "cookie"}, "腾讯视频 Cookie": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "", "kind": "cookie"}, "米游社 Cookie": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.cookie.js", "arg": "", "kind": "cookie"}, "一点万象 Cookie": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.cookie.js", "arg": "", "kind": "cookie"}, "小米商城 Cookie": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.cookie.js", "arg": "", "kind": "cookie"}, "小米抽奖 Cookie": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "", "kind": "cookie"}, "有品 Cookie": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "", "kind": "cookie"}, "龙湖App Cookie": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "", "kind": "cookie"}, "QQ音乐 Cookie": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "", "kind": "cookie"}, "万达电影 Cookie": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.cookie.js", "arg": "", "kind": "cookie"}, "听听FM Cookie": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "", "kind": "cookie"}, "WPS Cookie": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.cookie.js", "arg": "", "kind": "cookie"}, "扫描全能王 Cookie": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.cookie.js", "arg": "", "kind": "cookie"}, "追觅 Cookie": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "", "kind": "cookie"}, "灵狐灵购 Cookie": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "", "kind": "cookie"}, "NodeSeek Cookie": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.cookie.js", "arg": "", "kind": "cookie"}, "123社区 Cookie": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "", "kind": "cookie"}, "百度网盘 Cookie": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "", "kind": "cookie"}, "徕芬 Cookie": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "", "kind": "cookie"}, "顺丰速运 Cookie": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "", "kind": "cookie"}, "网易云 Cookie": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "", "kind": "cookie"}, "高德地图 Cookie": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "", "kind": "cookie"}, "高德地图 Cookie 2": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "", "kind": "cookie"}, "哈啰 Cookie": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "", "kind": "cookie"}, "爱康 Cookie": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "", "kind": "cookie"}, "什么值得买 Cookie": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "", "kind": "cookie"}, "拼多多 Cookie": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie 2": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie 3": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie 2": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie 3": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "小黑盒 Cookie": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "", "kind": "cookie"}, "泡泡玛特 Cookie": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "", "kind": "cookie"}, "途虎养车 Cookie": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "", "kind": "cookie"}, "海底捞 Cookie": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "", "kind": "cookie"}, "惠省红包墙 Cookie": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.cookie.js", "arg": "", "kind": "cookie"}, "名创优品 Cookie": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "", "kind": "cookie"}, "北京华联 Cookie": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "", "kind": "cookie"}, "龙德广场 Cookie": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "", "kind": "cookie"}, "龙湖天街 Cookie": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "", "kind": "cookie"}, "味多美 Cookie": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "", "kind": "cookie"}, "林里 Cookie": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "", "kind": "cookie"}, "影视飓风 Cookie": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "", "kind": "cookie"}};
const SWITCHES = {"pan1": "123网盘社区签到", "agentrouter": "AgentRouter 签到", "baidunetdisk": "百度网盘成长值签到", "bhg": "北京华联签到", "amap": "高德地图签到", "hellobike": "哈啰签到", "ikang": "爱康签到", "haidilao": "海底捞签到", "huisheng": "惠省红包墙领券", "laifen": "徕芬签到", "linghu": "灵狐灵购签到", "linli": "林里签到", "longde": "龙德广场签到", "lhtj": "龙湖天街签到", "lhtj_app": "龙湖天街 App 签到", "miniso": "名创优品签到", "mihoyo": "米游社签到", "nodeseek": "NodeSeek 签到", "ppmt": "泡泡玛特签到", "qqmusic": "QQ 音乐", "camscanner": "扫描全能王抽奖", "smzdm": "什么值得买签到", "pinduoduo": "拼多多签到", "unicom": "中国联通签到", "sfexpress": "顺丰速运签到", "tenvideo": "腾讯视频签到", "tingtingfm": "听听FM 签到", "tuhu": "途虎养车签到", "wanda": "万达电影签到", "sgcc": "网上国网签到", "netease": "网易云签到", "weibotalk": "微博超话签到", "wedome": "味多美签到", "wps": "WPS 签到与福利", "heybox": "小黑盒签到", "milottery": "小米抽奖签到", "mishop": "小米商城签到", "youpin": "小米有品签到", "newmixc": "一点万象签到", "youzan": "影视飓风签到", "cmcc": "中国移动签到", "dreame": "追觅签到"};

function envOf(ctx,k){ try{ const v=ctx.env&&ctx.env[k]; return v==null?'':String(v); }catch(e){ return ''; } }
const DEFAULT_OFF={cmcc:1,qqmusic:1,pinduoduo:1,tenvideo:1,laifen:1,netease:1,sgcc:1,agentrouter:1,huisheng:1}; // 与现有七模块重复/要密码/未审完默认关,填1开
const HARD_OFF={cmcc:1,qqmusic:1,pinduoduo:1,tenvideo:1,laifen:1,netease:1}; // 硬关,旧环境变量填1也不跑; laifen徕芬先刷新后签到不合CK规则,老板2027-01-01拍板硬关; netease网易云2027-01-02拆独立版(netease-module.yaml),合集版三次挂满被强杀硬关防重复跑
function disabled(ctx,key){
  if(!key||key==='summary') return false;
  // 2027-01-01: 合集版移动在汇总里出现且实际跑过,说明手机上开关值已是开启值,
  // 默认关挡不住已存值。重复项改硬关,只有专门填 合集重开_<英文名>=1 才启用。
  if(HARD_OFF[key]) return envOf(ctx,'合集重开_'+key).trim()!=='1';
  const v=envOf(ctx,key).trim();
  if(v==='#'||v==='0'||/^off$/i.test(v)||v==='关') return true;
  if(DEFAULT_OFF[key]) return !(v==='1'||v==='开'||/^on$/i.test(v)||v==='true');
  return false;
}
function mergeOn(ctx){ const v=envOf(ctx,'merge').trim().toLowerCase(); return !(v==='false'||v==='0'||v==='#'||v==='off'); }
function summaryArg(ctx){
  const parts=['merge='+(mergeOn(ctx)?'true':'false')];
  for(const k of Object.keys(SWITCHES)) parts.push(k+'='+(disabled(ctx,k)?'#':SWITCHES[k]));
  const pk=envOf(ctx,'push_key'); if(pk) parts.push('push_key='+pk);
  return parts.join('&');
}
function ckState(ctx,key){ try{ return ctx.storage.getJSON('paperclip_ck_state_'+key)||{}; }catch(e){ return {}; } }
function setCkState(ctx,key,st){ try{ ctx.storage.setJSON('paperclip_ck_state_'+key,st); }catch(e){} }
const CK_OK_RE=/Cookie\s*获取成功|获取成功|保存成功|抓取成功|已自动更新|已获取[^，。\n]{0,12}Cookie|Cookie\s*已(保存|更新|获取)|标识已保存/i;
const CK_BAD_RE=/CK\s*(已)?(失效|过期|无效)|Cookie\s*(可能)?(已)?(失效|过期|无效|解析失败|不完整|格式错误)|token\s*(已)?(失效|过期|无效)|openid\s*(已)?失效|会话(密钥)?\s*(已)?失效|s_k\s*(已)?过期|刷新\s*vusession\s*失败|缺\s*refresh_token|用户信息失效|请求已过期|not\s*login|未登录|重新登录|需要去登录|登录(态|状态)?\s*(已)?(失效|过期)|凭证(已)?(失效|过期)|请重新抓|重新抓取|重新触发抓取|重新打开页面抓取|重新获取\s*Cookie|重进[^，。\n]{0,10}抓取|重新进入[^，。\n]{0,10}抓取/i;
// 否定/条件句守卫: 这些文案里带失效字样但不是真失效, 判定前先剔掉
function stripGuards(t){
  return String(t||'')
    .replace(/\([^)]*若[^)]*\)/g,'').replace(/（[^）]*若[^）]*）/g,'')
    .replace(/非\s*Cookie\s*失效/g,'').replace(/重新抓取没有用/g,'')
    .replace(/若[^，。\n]{0,16}失效/g,'').replace(/爆款需重抓/g,'')
    .replace(/若提示[^，。\n]*/g,'');
}
function todayStr(){ const d=new Date(),z=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }

// 2026-12-31 系统修超时: 每入口内部预算必须先于模块 timeout 收尾。
// 原统一 260 秒: 汇总手动模块只有 180、网上国网 180, 内部比模块还长必被终止;
// QQ定时金币/红包雨原脚本给 1200 秒, 我们模块 300 内部 260, 每分钟叠跑挂满。
function budgetMs(entry,name){
  if(entry.kind==='cookie') return 45000;
  if(entry.kind==='report') return 60000;
  if(entry.kind==='summary'||entry.kind==='summary_manual') return 90000;
  if(entry.key==='qqmusic') return 240000; // 默认关;老板手动开也只给240秒主动收尾,不再挂满600
  if(entry.key==='netease') return 120000; // 2027-01-01 17:05仍挂满被强杀:预算200离模块240太近,被放弃的挂起请求还会拖住上下文;降120+排空3+拉脚本<=12=135,留105秒给平台回收
  if(entry.key==='cmcc') return 240000; // 默认关;手动开模块300内收尾
  if(entry.key==='sgcc') return 120000;
  if(['wps','milottery','agentrouter'].includes(entry.key)) return 400000;
  return 240000; // 普通签到模块300,内部240先收尾
}
async function runOriginal(ctx,entry,hooks,name){
  // 2026-12-31 真机「腾讯视频 Cookie」超时: 每次运行联网拉原脚本, 拉取上限 60 秒
  // 与模块 timeout 60 秒叠满, 网慢就被终止。改: 拉取限时 15 秒 + 成功后存缓存,
  // 拉不到/超时用上次缓存原样跑, 抓 CK 不再被拉脚本拖死。
  const validCode=c=>!!c&&c.length>=50&&!/^\s*</.test(c)&&!/^\s*<!doctype/i.test(c)&&(c.includes('$done')||c.includes('Env')||c.includes('checkinReport')||c.includes('$persistentStore')||c.includes('$notification')||c.includes('function'));
  const cacheKey='paperclip_script_cache_'+entry.key+'_'+entry.kind;
  const cacheAtKey=cacheKey+'_at';
  const CACHE_TTL_MS=24*3600*1000; // 缓存过期刷新: 抓凭证/汇总缓存存满24小时重拉上游, 拉不到用旧缓存不挂
  let code='';
  // 抓取类缓存优先: 2026-12-31 网易云 Cookie 抓成功后又超时, 根因之一是每次抓取都联网
  // 拉原脚本, App 一串请求触发多个抓取实例叠着等网络。已有缓存直接用缓存跑, 不联网;
  // 没缓存才拉, 拉取限时 10 秒。签到类仍联网拉最新版, 拉不到用缓存。
  const cacheFirst=true; // 全部入口缓存优先(24h过期重拉):每次联网拉原脚本只会叠加耗时与失败面
  if(cacheFirst){ try{
    const cached=ctx.storage.get(cacheKey)||'';
    const cachedAt=Number(ctx.storage.get(cacheAtKey)||0);
    // 未过期才直接用缓存; 过期/无时间戳(旧缓存)走下面重拉, 拉失败再回退旧缓存
    if(validCode(cached)&&cachedAt&&Date.now()-cachedAt<CACHE_TTL_MS&&cachedAt<=Date.now()) code=cached;
  }catch(e){} }
  if(!code||code.length<50){
    try{
      let fetchTimer;
      code=await Promise.race([
        (async()=>{ const resp=await ctx.http.get(entry.url,{timeout:10000,redirect:'follow'});
          if(resp.status>=400) throw new Error('拉取原脚本 HTTP '+resp.status); return await resp.text(); })(),
        new Promise((_,rej)=>{ fetchTimer=ORIG_SET_TIMEOUT(()=>rej(new Error('拉取原脚本超时')),12000); })
      ]).finally(()=>{ try{ORIG_CLEAR_TIMEOUT(fetchTimer);}catch(e){} });
      if(validCode(code)){ try{ ctx.storage.set(cacheKey,code); ctx.storage.set(cacheAtKey,String(Date.now())); }catch(e){} }
    }catch(e){ code=''; }
  }
  if(!validCode(code)){
    try{ code=ctx.storage.get(cacheKey)||''; }catch(e){}
  }
  if(!validCode(code)) throw new Error('拉取原脚本失败且无缓存');
  let doneVal, doneResolve;
  const donePromise=new Promise(r=>{doneResolve=r;});
  // 2027-01-01 根因: 内部预算到点只是让运行器 return, eval 出的上游异步循环
  // (sleep 链+请求链)还在同一上下文里继续跑, Egern 等上下文静默等到模块 timeout
  // 才强杀报超时 (QQ三入口/网易云/移动均精确死在模块 timeout 上)。
  // 主动收尾: 跟踪上游全部定时器, 到点/完成时清光并封死后续定时器与请求回调,
  // 上游循环失去推进力自然静默, 平台随即正常结束不再报超时。
  const _setTimeout=ORIG_SET_TIMEOUT,_clearTimeout=ORIG_CLEAR_TIMEOUT;
  const _setInterval=ORIG_SET_INTERVAL,_clearInterval=ORIG_CLEAR_INTERVAL;
  const timeoutMs0=budgetMs(entry,name);
  let deadlineAt=Infinity; // 审计:deadline在eval前才起算,拉脚本/读body不吃签到预算
  let finished=false,draining=false,drainCbs=0,reqCount=0;
  const liveTimers=new Map(); const pendingHttp=new Set(); let statusPoll=null;
  let wrapST=null,wrapSI=null,wrapCT=null,wrapCI=null;
  const finish=()=>{ if(finished)return; finished=true;
    if(statusPoll){ try{_clearInterval(statusPoll);}catch(e){} statusPoll=null; }
    liveTimers.forEach((v,id)=>{ try{_clearTimeout(id);}catch(e){} try{_clearInterval(id);}catch(e){} });
    liveTimers.clear(); pendingHttp.clear();
    // 还原全局定时器, 防上下文复用时下一轮捕获到本轮封死版
    try{ if(globalThis.setTimeout===wrapST)globalThis.setTimeout=_setTimeout;
      if(globalThis.setInterval===wrapSI)globalThis.setInterval=_setInterval;
      if(globalThis.clearTimeout===wrapCT)globalThis.clearTimeout=_clearTimeout;
      if(globalThis.clearInterval===wrapCI)globalThis.clearInterval=_clearInterval; }catch(e){} };
  // 排空: 预算到点不直接封死。挂起的请求/睡眠若永不回调, 上游 async 链停在半空,
  // 平台等上下文静默等到模块 timeout 强杀。排空期把挂起回调以失败推进、新请求立刻
  // 失败、新睡眠立刻醒, 让上游自己走完 finally 调 $done; 8秒硬封顶防死循环。
  const startDrain=onHard=>{ if(finished||draining)return; draining=true;
    console.log('[paperclip] '+name+' 预算到点排空 runner '+RUNNER_VER);
    if(statusPoll){ try{_clearInterval(statusPoll);}catch(e){} statusPoll=null; }
    const https=[...pendingHttp]; pendingHttp.clear();
    https.forEach(cb=>{ if(finished)return; try{cb('内部预算超时',null,null);}catch(e){} });
    const timers=[...liveTimers.values()]; liveTimers.forEach((v,id)=>{ try{_clearTimeout(id);}catch(e){} try{_clearInterval(id);}catch(e){} }); liveTimers.clear();
    timers.forEach(t=>{ if(finished)return; if(!t.interval&&drainCbs<1000){ drainCbs++; try{t.fn(...t.args);}catch(e){} } });
    _setTimeout(()=>{ finish(); if(onHard)onHard(); },entry.key==='netease'?3000:8000); };
  const resolveDone=v=>{ finish(); doneResolve(v); };
  // header 大小写各引擎不一, 原样保留再补一份小写键, 脚本按哪种大小写取都能拿到
  const hdrs=h=>{ const o={}; try{ if(h&&h.forEach)h.forEach((v,k)=>{o[k]=v;}); }catch(e){}
    try{ Object.keys(h||{}).forEach(k=>{ if(typeof h[k]==='string')o[k]=h[k]; }); }catch(e){}
    Object.keys(o).forEach(k=>{ const lk=k.toLowerCase(); if(!(lk in o))o[lk]=o[k]; }); return o; };
  let reqBody='', respBody='';
  const readText=async obj=>{ let rt; try{ return await Promise.race([obj.text(),
    new Promise(r=>{ rt=ORIG_SET_TIMEOUT(()=>r(''),5000); })]); }catch(e){ return ''; }
    finally{ try{ORIG_CLEAR_TIMEOUT(rt);}catch(e){} } };
  if(ctx.request) reqBody=await readText(ctx.request);
  if(ctx.response) respBody=await readText(ctx.response);
  const G=globalThis;
  // 手动入口强制 merge=false, 点完立刻有通知, 不等汇总
  G.$argument = entry.arg==='summary' ? summaryArg(ctx)
              : entry.arg==='merge' ? ('merge='+((entry.kind==='manual')?'false':(mergeOn(ctx)?'true':'false'))) : '';
  // 老脚本签名常用 escape/unescape/atob/btoa, 引擎缺哪个补哪个
  if(typeof G.escape!=='function') G.escape=s=>encodeURIComponent(String(s)).replace(/%20/g,'+');
  if(typeof G.unescape!=='function') G.unescape=s=>{ try{ return decodeURIComponent(String(s).replace(/\+/g,'%20')); }catch(e){ return String(s); } };
  if(typeof G.atob!=='function'||typeof G.btoa!=='function'){
    const B64='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    if(typeof G.btoa!=='function') G.btoa=s=>{ s=String(s); let o='';
      for(let i=0;i<s.length;i+=3){ const a=s.charCodeAt(i),b=s.charCodeAt(i+1),c=s.charCodeAt(i+2);
        o+=B64[a>>2]+B64[((a&3)<<4)|((b||0)>>4)]+(isNaN(b)?'=':B64[((b&15)<<2)|((c||0)>>6)])+(isNaN(c)?'=':B64[c&63]); }
      return o; };
    if(typeof G.atob!=='function') G.atob=s=>{ s=String(s).replace(/[^A-Za-z0-9+/=]/g,''); let o='';
      for(let i=0;i<s.length;i+=4){ const a=B64.indexOf(s[i]),b=B64.indexOf(s[i+1]),c=B64.indexOf(s[i+2]),d=B64.indexOf(s[i+3]);
        o+=String.fromCharCode((a<<2)|(b>>4)); if(c>=0&&s[i+2]!=='=')o+=String.fromCharCode(((b&15)<<4)|(c>>2));
        if(d>=0&&s[i+3]!=='=')o+=String.fromCharCode(((c&3)<<6)|d); }
      return o; };
  }
  G.$environment={'surge-version':'Egern-compat'};
  if(ctx.request) G.$request={url:String(ctx.request.url||''),method:ctx.request.method||'GET',
                 headers:hdrs(ctx.request.headers),body:reqBody}; else delete G.$request;
  if(ctx.response) G.$response={status:ctx.response.status,headers:hdrs(ctx.response.headers),body:respBody};
  else delete G.$response;
  // 状态写穿守卫(审计): eval前快照 status/detail; finished后迟到写一律丢弃;
  // draining排空期降级写丢弃(今日ok不被超时fail/cookie盖掉),只许升级或同级。
  const snap={}; const snapInit={};
  const snapOf=k=>{ if(!(k in snap)){ try{ snap[k]=ctx.storage.get(k)||''; }catch(e){ snap[k]=''; }
    if(!(k in snapInit)) snapInit[k]=snap[k]; } return snap[k]; };
  const rankOf=raw=>{ try{ const o=JSON.parse(raw||'null'); if(!o)return -1;
    return o.s==='ok'?3:o.s==='cookie'?2:o.s==='fail'?1:o.s==='none'?0:-1; }catch(e){ return -1; } };
  const isTodayRaw=raw=>{ try{ const o=JSON.parse(raw||'null'); if(!o||!o.t)return false;
    const tt=o.t<1e12?o.t*1000:o.t; const d=new Date(tt);
    return (d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))===todayStr();
    }catch(e){ return false; } };
  G.$persistentStore={
    read:k=>{ try{
      if(entry.key==='summary'){
        if(/_(status|detail)$/.test(k)){ const kk=k.replace(/_(status|detail)$/,'');
          if(!SWITCHES[kk]||disabled(ctx,kk)) return '';
          if(/_status$/.test(k)){ const raw=ctx.storage.get(k)||'';
            if(raw&&!isTodayRaw(raw)) return JSON.stringify({s:'none',msg:'今日待跑',t:Date.now()}); } }
        if(k==='checkin_registry'){ try{ const reg=JSON.parse(ctx.storage.get(k)||'{}')||{};
          Object.keys(reg).forEach(rk=>{ const kk=rk.replace(/_status$/,'');
            if(!SWITCHES[kk]||disabled(ctx,kk)) delete reg[rk]; }); // registry只保留启用项
          return JSON.stringify(reg); }catch(e){ return '{}'; } }
      }
      const v=ctx.storage.get(k); return v==null?'':v; }catch(e){ return ''; } },
    write:(v,k)=>{ try{
      if(/_(status|detail)$/.test(k)||k==='checkin_registry'){
        if(finished) return true; // 收尾后迟到写丢弃,防旧轮盖新状态
        if(draining){
          const old=snapOf(k);
          if(/_status$/.test(k)&&isTodayRaw(old)&&rankOf(String(v))<rankOf(old)) return true; // 降级写丢弃
          if(/_detail$/.test(k)&&rankOf(snapOf(k.replace(/_detail$/,'_status')))===3&&isTodayRaw(snapOf(k.replace(/_detail$/,'_status')))) return true;
        }
      }
      ctx.storage.set(k,String(v));
      if(/_(status|detail)$/.test(k)) snap[k]=String(v); // 守卫基准随本轮成功写更新,排空降级与最新比
      return true; }catch(e){ return false; } } };
  const NO_CK_RE=/未抓取|缺少\s*Cookie|未获取[^，。\n]{0,8}(cookie|CK)|请更新\s*cookie|更新\s*Cookie|未抓到|没有\s*Cookie|cookie\s*为空|未获取到\s*cookie/i;
  const postNotify=(t,s2,b)=>{
      if(finished) return; // 审计:先查finished,迟到通知不记账不弹
      const text=[t,s2,b].filter(Boolean).join(' ');
      if(draining&&/失败|异常|超时|失效|错误/.test(text)) return; // 排空期超时连锁失败通知丢弃
      if(hooks&&hooks.onNotify) hooks.onNotify(text);
      // 无 CK/失败通知节流: 统一汇总模式下结果进汇总即可, 不再单独刷屏
      // (贴吧/B站类无CK每天刷失败即此类; 本合集无此二入口, 同类文案一并挡);
      // 非汇总模式同类每天最多弹1次。手动入口照常弹。
      if(entry.kind==='checkin'&&(NO_CK_RE.test(text)||/失败|异常|超时/.test(text))){
        if(mergeOn(ctx)) return;
        const nk='paperclip_notify_fail_'+entry.key+'_'+todayStr();
        try{ if(ctx.storage.get(nk)) return; ctx.storage.set(nk,'1'); }catch(e){}
      }
      try{ ctx.notify({title:String(t||''),subtitle:String(s2||''),body:String(b||''),sound:true,duration:8}); }catch(e){}
      // 抓取已报成功就别再等原脚本收尾: 有些脚本成功后还挂着异步请求不调 $done,
      // 等满内部兜底会被 Egern 终止报超时 (网易云 07:35 成功、07:36 超时即此类叠加)。
      // 成功文案出现后 1 秒宽限即自行收尾, 宽限内原脚本正常 $done 不受影响。
      if(entry.kind==='cookie'&&CK_OK_RE.test(text)&&!/稍后自动补全/.test(text))
        _setTimeout(()=>resolveDone(doneVal||{}),1000);
      // 汇总/手动已弹结果通知却不调 $done (汇总 11:30 出结果、后续仍挂) -> 2 秒宽限强制收尾
      if(entry.kind==='summary'||entry.kind==='summary_manual')
        _setTimeout(()=>resolveDone(doneVal||{}),2000);
      // 手动入口已弹结果却不调 $done: 3秒宽限主动收尾
      if(entry.kind==='manual') _setTimeout(()=>resolveDone(doneVal||{}),3000);
    };
  G.$notification={ post:postNotify };
  G.$notify=postNotify;
  const send=(method,req,cb)=>{
    reqCount++;
    let reqCap=200;
    if(entry.key==='netease'){ let acc=1; try{ const a=JSON.parse(ctx.storage.get('netease_cookie')||'[]');
      if(Array.isArray(a)&&a.length) acc=a.length; }catch(e){}
      reqCap=Math.min(120,45*acc); } // 审计:封顶按账号数放大,上限120
    if(finished||draining||reqCount>reqCap){ // 排空/超封顶: 立刻失败回调推进上游收尾,不挂起
      if(drainCbs<1000){ drainCbs++; _setTimeout(()=>{ try{cb(finished||draining?'内部预算超时':'请求数超上限',null,null);}catch(e){} },0); }
      return; }
    let called=false; const once=(...a)=>{ if(!called&&!finished){called=true;pendingHttp.delete(once);cb(...a);} };
    pendingHttp.add(once);
    (async()=>{
      try{
        const r=typeof req==='string'?{url:req}:(req||{});
        // 单次请求整体限时封顶 12 秒 (含读 body) 且不超过整轮剩余预算:
        // 只给 http 设 timeout 挡不住 resp.text() 挂起。
        const remain=deadlineAt-Date.now();
        if(remain<=0){ once('内部预算超时',null,null); return; }
        const capMax=entry.key==='netease'?6000:12000;
        const cap=Math.max(1000,Math.min(capMax,remain,(r.timeout?(r.timeout>1000?r.timeout:r.timeout*1000):capMax)));
        const opts={headers:r.headers||{},timeout:cap,
                    redirect:r['auto-redirect']===false?'manual':'follow'};
        // 网易云 interface3 是国内接口,走规则代理时请求常挂起拖满整轮;直连绕开代理
        if(entry.key==='netease'&&String(r.url||'').includes('interface3.music.163.com')) opts.policy='DIRECT';
        if(r.body!=null) opts.body=typeof r.body==='string'?r.body:JSON.stringify(r.body);
        const fn=ctx.http[method.toLowerCase()]||ctx.http.get;
        let capTimer;
        const out=await Promise.race([
          (async()=>{ const resp2=await fn.call(ctx.http,r.url,opts);
            const data=await resp2.text();
            return {status:resp2.status,statusCode:resp2.status,headers:hdrs(resp2.headers),body:data}; })(),
          new Promise((_,rej)=>{ capTimer=_setTimeout(()=>rej(new Error('请求超时')),cap+1000); })
        ]).finally(()=>{ try{_clearTimeout(capTimer);}catch(e){} });
        once(null,out,out.body);
      }catch(e){ once(String((e&&e.message)||e),null,null); }
    })();
  };
  G.$httpClient={ get:(req,cb)=>send('GET',req,cb), post:(req,cb)=>send('POST',req,cb),
                  put:(req,cb)=>send('PUT',req,cb), delete:(req,cb)=>send('DELETE',req,cb),
                  head:(req,cb)=>send('HEAD',req,cb), patch:(req,cb)=>send('PATCH',req,cb) };
  // fetch/XHR 封到同一 send(审计): 上游若改用 fetch/XHR 也受封顶/排空/finished 约束,不绕路
  G.fetch=(input,init)=>new Promise((resolve,reject)=>{
    const url=typeof input==='string'?input:String((input&&input.url)||'');
    const method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();
    const headers=(init&&init.headers)||{};
    const body=init&&init.body!=null?init.body:undefined;
    send(method,{url,headers,body},(err,out,data)=>{
      if(finished) return reject(new Error('已收尾'));
      if(err) return reject(new Error(String(err)));
      const hd=out.headers||{};
      resolve({status:out.status,ok:out.status>=200&&out.status<300,headers:{
        get:n=>{ const k=Object.keys(hd).find(x=>x.toLowerCase()===String(n).toLowerCase()); return k?hd[k]:null; },
        forEach:f=>Object.keys(hd).forEach(k=>f(hd[k],k))},
        text:async()=>data||'',json:async()=>JSON.parse(data||'{}')});
    });
  });
  G.XMLHttpRequest=class{
    constructor(){ this.headers={}; this.readyState=0; this.status=0; this.responseText=''; }
    open(m,u){ this.method=String(m||'GET').toUpperCase(); this.url=u; this.readyState=1; }
    setRequestHeader(k,v){ this.headers[k]=v; }
    getResponseHeader(n){ const hd=this._hd||{}; const k=Object.keys(hd).find(x=>x.toLowerCase()===String(n).toLowerCase()); return k?hd[k]:null; }
    send(body){ send(this.method||'GET',{url:this.url,headers:this.headers,body},(err,out,data)=>{
      if(finished) return;
      this.readyState=4;
      if(err){ this.status=0; if(this.onerror)this.onerror(new Error(String(err))); return; }
      this.status=out.status; this._hd=out.headers||{}; this.responseText=data||''; this.response=data||'';
      if(this.onreadystatechange)this.onreadystatechange();
      if(this.onload)this.onload();
    }); }
  };
  G.$done=v=>{ doneVal=v||{}; resolveDone(doneVal); };
  // 包装全局定时器跟踪上游 sleep/interval: 超出整轮预算的长睡直接不排
  // (循环停在原地等预算收尾, 不再睡过头被平台强杀); 收尾后新定时器一律不排。
  wrapST=(fn,ms,...a)=>{ if(finished)return 0;
    if(draining){ if(drainCbs>=1000)return 0; drainCbs++;
      return _setTimeout(()=>{ if(!finished)fn(...a); },0); }
    const delay=Math.min(Math.max(0,Number(ms)||0),Math.max(0,deadlineAt-Date.now()));
    const id=_setTimeout(()=>{ liveTimers.delete(id); if(!finished)fn(...a); },delay);
    liveTimers.set(id,{fn,args:a,interval:false}); return id; };
  wrapST.__pcOrig=_setTimeout; G.setTimeout=wrapST;
  wrapSI=(fn,ms,...a)=>{ if(finished||draining)return 0;
    const id=_setInterval(()=>{ if(!finished&&!draining)fn(...a); },Math.max(1,Number(ms)||1));
    liveTimers.set(id,{fn,args:a,interval:true}); return id; };
  wrapSI.__pcOrig=_setInterval; G.setInterval=wrapSI;
  wrapCT=id=>{ liveTimers.delete(id); try{_clearTimeout(id);}catch(e){} };
  wrapCT.__pcOrig=_clearTimeout; G.clearTimeout=wrapCT;
  wrapCI=id=>{ liveTimers.delete(id); try{_clearInterval(id);}catch(e){} };
  wrapCI.__pcOrig=_clearInterval; G.clearInterval=wrapCI;
  // 原脚本为顶层语句 + 异步回调, eval 后等 $done; 预算到点主动收尾(见上)
  let timer; const timeoutPromise=new Promise(r=>{ timer=_setTimeout(()=>startDrain(()=>r({__timeout:true})),timeoutMs0); });
  // 注:timer在eval前一刻才真正排(见下方),此处仅建promise占位
  // 干完立刻收尾: 上游把今日状态写进 <key>_status 即视为本轮干完
  // (2027-01-01 QQ+244/网易云+1838 状态已写却挂到被强杀),宽限5秒强制结束,
  // 不等上游自己调 $done。状态在本轮开始后更新才算,旧状态不触发。
  let evalStart=0;
  if(entry.kind==='checkin'||entry.kind==='manual'){
    let graceArmed=false;
    statusPoll=_setInterval(()=>{ if(finished||graceArmed)return;
      try{ const st=JSON.parse(ctx.storage.get(entry.key+'_status')||'null');
        if(st&&st.t&&!/^(进行中|运行中)/.test(String(st.msg||''))){ const tt=st.t<1e12?st.t*1000:st.t;
          if(evalStart&&tt>=evalStart){ graceArmed=true;
            _setTimeout(()=>resolveDone(doneVal||{}),5000); } }
      }catch(e){} },3000);
  }
  // 网易云上游改造(2027-01-01):7步顺序跑+状态最后才写+等待多,一步挂住整轮无状态被强杀。
  // 砍等待(听歌3~6->1~2秒/红包雨8~10->5~6秒/抽奖2~4->1~2秒)、封顶红包雨每时段6局抽奖每种3次,
  // 每步完成立刻落盘检查点状态(只签到一步也有记录),最终状态照常覆盖。
  if(entry.key==='netease'&&(entry.kind==='checkin'||entry.kind==='manual')){
    const before=code;
    code=code.replace('await wait(3, 6)','await wait(1, 2)')
             .replace('await wait(8, 10)','await wait(5, 6)')
             .replace('await wait(2, 4)','await wait(1, 2)')
             .replace('i < (d.remainingChance || 0)','i < Math.min(6, d.remainingChance || 0)')
             .replace('c.data.remainChance : 0','Math.min(3, c.data.remainChance || 0) : 0')
             .replace('lines.push(...[].concat(r.line));',
               'lines.push(...[].concat(r.line)); try{ $persistentStore.write(JSON.stringify({v:1,t:Date.now(),name:"网易云",s:(r.undone&&r.undone.length)?"fail":"ok",msg:("进行中·已完成"+n+" +"+(gain+(r.gain||0))+"云贝 runner 20270102i").slice(0,100)}),"netease_status"); }catch(e){}');
    console.log('[paperclip] 网易云上游改造 '+(code!==before?'已生效':'未命中,按原样跑')+' runner '+RUNNER_VER);
    // 今日尚无状态先写运行中占位,被强杀汇总也看得到本轮跑过;今日已有状态不覆盖
    try{ const old=JSON.parse(ctx.storage.get('netease_status')||'null');
      const oldToday=old&&old.t&&new Date(old.t<1e12?old.t*1000:old.t).toDateString()===new Date().toDateString();
      if(!oldToday) ctx.storage.set('netease_status',JSON.stringify({s:'fail',msg:'运行中 runner '+RUNNER_VER,t:Date.now()}));
    }catch(e){}
  }
  snapOf(entry.key+'_status'); snapOf(entry.key+'_detail'); // eval前快照
  evalStart=Date.now(); deadlineAt=evalStart+timeoutMs0; // deadline与预算定时器同刻起算
  try{ (0,eval)(code); }catch(e){ finish(); try{_clearTimeout(timer);}catch(_){} throw e; }
  const v=await Promise.race([donePromise,timeoutPromise]);
  try{_clearTimeout(timer);}catch(e){}
  finish();
  return {done:v,reqBody,respBody,snap:{status:snapInit[entry.key+'_status']||'',detail:snapInit[entry.key+'_detail']||''}};
}

// 今日分类(审计): 非今日状态不计数归待跑;严格按 s 分类
// ok=成功 cookie=待重抓 fail=失败 none/无记录/非今日=待跑;CK待重抓标记优先(今日ok除外)
function collectToday(ctx){
  const res={ok:[],cookie:[],fail:[],pending:[],enabled:0,disabled:0,total:Object.keys(SWITCHES).length};
  for(const k of Object.keys(SWITCHES)){
    if(disabled(ctx,k)){ res.disabled++; continue; }
    res.enabled++;
    let st=null; try{ st=JSON.parse(ctx.storage.get(k+'_status')||'null'); }catch(e){}
    const ck=ckState(ctx,k);
    let isToday=false;
    if(st&&st.t){ const tt=st.t<1e12?st.t*1000:st.t; const d=new Date(tt);
      isToday=(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))===todayStr(); }
    const msg=st?String(st.msg||st.text||''):'';
    const asset=st&&st.asset&&!msg.includes(String(st.asset))?' · '+st.asset:'';
    const item={key:k,name:SWITCHES[k],msg,asset};
    if(ck.needRecapture&&!(isToday&&st&&st.s==='ok')) res.cookie.push(item);
    else if(!isToday||!st) res.pending.push(item);
    else if(st.s==='ok') res.ok.push(item);
    else if(st.s==='cookie') res.cookie.push(item);
    else if(st.s==='none'){ if(ck.captured) res.cookie.push(item); else res.pending.push(item); }
    else res.fail.push(item);
  }
  return res;
}
function summaryCounts(r){
  if(!r.enabled) return '未启用 · 入口全关';
  return '成功 '+r.ok.length+' · 待重抓 '+r.cookie.length+' · 失败 '+r.fail.length+' · 待跑 '+r.pending.length;
}
function lastSummaryText(ctx){
  try{ const t=parseInt(ctx.storage.get('paperclip_summary_at')||'0',10);
    if(t>0){ const d=new Date(t),z=n=>String(n).padStart(2,'0');
      return '上次汇总 '+(d.getMonth()+1)+'-'+z(d.getDate())+' '+z(d.getHours())+':'+z(d.getMinutes()); } }catch(e){}
  return '还没跑过汇总(默认每天11:30)';
}
function nativeSummary(ctx){
  const r=collectToday(ctx);
  const lines=[];
  if(r.cookie.length) lines.push('需重新抓取:'+r.cookie.map(x=>x.name+(x.msg?'('+x.msg+')':'')).join('、'));
  if(r.fail.length) lines.push('失败:'+r.fail.map(x=>x.name+(x.msg?'('+x.msg+')':'')).join('、'));
  r.ok.forEach(x=>lines.push(x.name+' '+(x.msg||'签到成功')+x.asset)); // 奖励全文+asset,不截断
  if(r.pending.length) lines.push('待跑 '+r.pending.length+':'+r.pending.map(x=>x.name).join('、'));
  if(!r.enabled) lines.push('合集入口都关着(开关填 # 或硬关),未启用签到;想跑哪个把对应开关的 # 去掉');
  else if(!lines.length) lines.push('已启用 '+r.enabled+' 个,今天还没有签到记录,先抓 CK 再等定时签到');
  lines.push(lastSummaryText(ctx));
  try{ ctx.storage.set('paperclip_summary_at',String(Date.now())); }catch(e){}
  try{ ctx.notify({title:'Paperclip 签到汇总',subtitle:summaryCounts(r),body:lines.join('\n'),sound:true,duration:8}); }catch(e){}
  return r;
}

function widget(ctx){
  const refreshAfter=new Date(Date.now()+600*1000).toISOString(); // 老板定:每10分钟刷新
  const r=collectToday(ctx);
  const lines=[];
  r.cookie.forEach(x=>lines.push('🔁 '+x.name+' CK失效待重抓'));
  r.fail.forEach(x=>lines.push('❌ '+x.name+' '+(x.msg||'失败').split('\n')[0].slice(0,40)));
  r.ok.forEach(x=>lines.push('✅ '+x.name+' '+(x.msg||'成功').split('\n')[0].slice(0,40)+x.asset));
  if(r.pending.length) lines.push('⏳ 待跑 '+r.pending.length+':'+r.pending.slice(0,6).map(x=>x.name).join('、')+(r.pending.length>6?'…':''));
  const head={type:'stack',direction:'row',alignItems:'center',gap:8,children:[
    {type:'stack',direction:'row',width:18,height:18,borderRadius:5,backgroundColor:'#34C759',children:[{type:'spacer'}]},
    {type:'text',text:'Paperclip 签到汇总',font:{size:16,weight:'bold'},textColor:'#1C1C1E',maxLines:1},
    {type:'spacer'},
    {type:'stack',direction:'row',alignItems:'center',padding:[5,11,5,11],borderRadius:999,backgroundColor:'#FFFFFF',
     children:[{type:'text',text:summaryCounts(r),font:{size:13,weight:'bold'},textColor:'#1C1C1E',maxLines:1}]}]};
  if(!r.enabled){ lines.push('合集入口都关着,未启用签到'); lines.push('想跑哪个把对应开关的 # 去掉'); }
  else if(!r.ok.length&&!r.cookie.length&&!r.fail.length) lines.push('已启用 '+r.enabled+' 个 · 今天还没跑出记录');
  lines.push(lastSummaryText(ctx));
  const body=(lines.length?lines.slice(0,8):['已启用 '+r.enabled+' 个 · 今天还没跑出记录'])
    .map(t=>({type:'text',text:t,font:{size:14,weight:'semibold'},textColor:'#1C1C1E',maxLines:1,minScale:0.8}));
  const card={type:'stack',direction:'column',flex:1,gap:6,alignItems:'start',padding:[12,14,12,14],
    borderRadius:20,backgroundColor:'#FFFFFF',shadowColor:'#00000014',shadowRadius:6,
    shadowOffset:{x:0,y:2},children:body.concat([{type:'text',text:'每10分钟刷新',font:{size:12,weight:'semibold'},textColor:'#8E8E93',maxLines:1}])};
  return {type:'widget',backgroundColor:'#F2F2F7',refreshAfter,padding:10,gap:8,
    children:[head,{type:'stack',direction:'row',gap:8,alignItems:'center',children:[card]}]};
}

export default async function(ctx){
  const name=(ctx.script&&ctx.script.name)||'';
  console.log('[paperclip] runner '+RUNNER_VER+' '+name);
  const entry=REGISTRY[name];
  if(!entry){ console.log('[paperclip] 未知脚本名 '+name); return undefined; }
  if(entry.kind==='widget') return widget(ctx);
  if(disabled(ctx,entry.key)) return undefined;

  // 汇总定时: 每分钟醒来, 到设定时间后今天只跑一次 (错过自动补)
  // 审计:汇总标记移到通知后写,通知前被杀不丢单,下分钟自动补发
  let pendingSummaryMark=false;
  if(entry.kind==='summary'&&ctx.cron){
    const h=parseInt(envOf(ctx,'汇总小时'),10), m=parseInt(envOf(ctx,'汇总分钟'),10);
    const sh=(h>=0&&h<=23)?h:11, sm=(m>=0&&m<=59)?m:30;
    const n=new Date();
    if(n.getHours()*60+n.getMinutes()<sh*60+sm) return undefined;
    let last=''; try{ last=ctx.storage.get('paperclip_summary_date')||''; }catch(e){}
    if(last===todayStr()) return undefined;
    pendingSummaryMark=true;
  }

  // CK 已抓到且未失效: 抓取直接跳过, 不覆盖不弹通知。
  // 按抓取入口分别记时间: 多入口脚本 (高德 replay/联通登录响应/移动多入口等)
  // 每个入口各抓一次, 先抓到的不挡后抓的; 失效标记之后, 旧入口才允许重抓。
  if(entry.kind==='cookie'){
    const st=ckState(ctx,entry.key);
    // force 一次性消费(审计): 重抓_<名>=1 只生效一轮,消费后同值不再强制;
    // 把变量改回非1再填1才重新武装。force 绕120秒抓取节流。
    const forceRaw=envOf(ctx,'重抓_'+entry.key).trim()==='1';
    let force=false;
    if(forceRaw&&!st.forceConsumed){ force=true; st.forceConsumed=Date.now();
      if(!st.pendingEntries){ const names=Object.keys(REGISTRY).filter(n=>REGISTRY[n].kind==='cookie'&&REGISTRY[n].key===entry.key);
        if(names.length>1) st.pendingEntries=names; }
      setCkState(ctx,entry.key,st); }
    else if(!forceRaw&&st.forceConsumed){ delete st.forceConsumed; setCkState(ctx,entry.key,st); }
    const entryAt=(st.entries&&st.entries[name])||0;
    if(!force&&entryAt&&(!st.needRecapture||entryAt>(st.at||0))) return undefined;
    // 已有 CK 且未标记失效: 立刻同步收尾跳过, 不联网拉原脚本 (老板规矩: 抓到不再抓)。
    // 多入口脚本 (高德/移动/联通各入口抓不同数据、微博/米游社两段式) captured 只代表
    // 其中一段/一入口抓到, 仍按入口级 entries 判断, 不在此整体跳过。
    const multiEntry=['amap','cmcc','unicom','weibotalk','mihoyo'].includes(entry.key);
    if(!force&&!multiEntry&&st.captured&&!st.needRecapture) return undefined;
    // 抓取节流锁: App 进页面一串请求会触发多个抓取实例, 第一个还没抓完标记,
    // 后面的也全跑起来叠着等网络/等收尾, 最后报超时 (网易云 07:35 成功后 07:36 超时)。
    // 同一入口 120 秒内只放行一次抓取, 其余立刻跳过; 先写尝试时间再跑原脚本。
    const attemptAt=(st.attempts&&st.attempts[name])||0;
    const inPending=Array.isArray(st.pendingEntries)&&st.pendingEntries.includes(name);
    if(!force&&!inPending&&Date.now()-attemptAt<120000) return undefined;
    const attempts=Object.assign({},st.attempts||{}); attempts[name]=Date.now();
    setCkState(ctx,entry.key,Object.assign({},ckState(ctx,entry.key),{attempts}));
  }

  // 叠跑锁 + 高频入口节流: QQ定时金币 cron 每分钟、哈啰每5分钟、汇总每分钟醒来,
  // 上一轮没收尾下一轮又起, 叠着挂满被终止报超时 (定时金币约6分钟一条整天)。
  // 同名入口上一轮未结束 (锁龄<预算+60秒) 直接跳过; 定时金币两次尝试至少隔5分钟;
  // 今日已有成功状态且30分钟内跑过定时金币也跳过。手动入口不受节流、只受锁。
  // 今日已成功不重复跑全量(多时段入口除外); 失败30分钟内不重试, 防叠跑刷屏
  if(entry.kind==='checkin'&&ctx.cron&&!['netease','qqmusic'].includes(entry.key)){ // 哈啰/龙湖App同类:今日ok跳过,失败30分钟退避
    try{ const st0=JSON.parse(ctx.storage.get(entry.key+'_status')||'null');
      if(st0&&st0.t){ const tt=st0.t<1e12?st0.t*1000:st0.t; const d0=new Date(tt);
        const sameDay=(d0.getFullYear()+'-'+String(d0.getMonth()+1).padStart(2,'0')+'-'+String(d0.getDate()).padStart(2,'0'))===todayStr();
        if(sameDay&&st0.s==='ok') return undefined;
        if(sameDay&&st0.s==='fail'&&Date.now()-tt<30*60*1000) return undefined; }
    }catch(e){}
  }
  const lockKey='paperclip_run_lock_'+entry.key, attKey='paperclip_last_attempt_'+name;
  let lockTs=0;
  if(entry.kind!=='cookie'&&entry.kind!=='report'){
    let prevLock=0,lastAtt=0;
    try{ prevLock=Number(ctx.storage.get(lockKey)||0); lastAtt=Number(ctx.storage.get(attKey)||0); }catch(e){}
    const nowMs=Date.now();
    if(prevLock&&nowMs-prevLock<budgetMs(entry,name)+60000&&nowMs>=prevLock) return undefined; // 锁龄=预算+60
    if(name==='QQ 音乐定时金币'&&entry.kind==='checkin'){
      if(lastAtt&&nowMs-lastAtt<300000) return undefined;
    }
    lockTs=nowMs;
    try{ ctx.storage.set(lockKey,String(lockTs)); ctx.storage.set(attKey,String(lockTs)); }catch(e){}
  }
  const clearLock=()=>{ if(lockTs){ try{
    if(Number(ctx.storage.get(lockKey)||0)===lockTs) ctx.storage.set(lockKey,'0'); }catch(e){} } };

  // 汇总走运行器自算(今日过滤/严格分类/待跑数/奖励全文),不再 eval 上游汇总计数旧状态
  if(entry.kind==='summary'||entry.kind==='summary_manual'){
    try{
      if(entry.kind==='summary'&&ctx.cron&&!mergeOn(ctx)){ /* merge关:不弹汇总 */ }
      else nativeSummary(ctx);
      if(pendingSummaryMark) try{ ctx.storage.set('paperclip_summary_date',todayStr()); }catch(e){} // 通知后才写标记
    } finally { clearLock(); }
    return undefined;
  }
  let notifyText='';
  const hooks={onNotify:t=>{ notifyText+='\n'+t; }};
  let result;
  try{ result=await runOriginal(ctx,entry,hooks,name); }
  catch(e){
    clearLock();
    console.log('[paperclip] '+name+' 异常 '+((e&&e.message)||e));
    if(entry.kind!=='cookie'){ // 异常通知节流:定时同入口每天最多1次(哈啰/龙湖App等高频入口防刷),手动照常
      let show=true;
      if(ctx.cron){ const nk='paperclip_notify_exc_'+entry.key+'_'+todayStr();
        try{ if(ctx.storage.get(nk)) show=false; else ctx.storage.set(nk,'1'); }catch(_){} }
      if(show) try{ ctx.notify({title:name,body:'执行异常: '+String((e&&e.message)||e).slice(0,160),sound:true,duration:8}); }catch(_){} }
    return undefined;
  }

  if(result.done&&result.done.__timeout){
    console.log('[paperclip] '+name+' 内部预算超时收尾');
    if(entry.kind==='checkin'||entry.kind==='manual'){
      try{ const old=JSON.parse(ctx.storage.get(entry.key+'_status')||'null');
        const oldToday=old&&old.t&&new Date(old.t<1e12?old.t*1000:old.t).toDateString()===new Date().toDateString();
        if(!oldToday){
          // 超时回滚: eval前快照是今日ok而现状态被降级,恢复快照 status/detail
          let snapOk=false; try{ const so=JSON.parse(result.snap&&result.snap.status||'null');
            snapOk=so&&so.s==='ok'&&so.t&&new Date(so.t<1e12?so.t*1000:so.t).toDateString()===new Date().toDateString(); }catch(_){}
          if(snapOk){ ctx.storage.set(entry.key+'_status',result.snap.status);
            if(result.snap.detail) ctx.storage.set(entry.key+'_detail',result.snap.detail);
            console.log('[paperclip] '+name+' 预算超时回滚今日ok快照'); }
          else ctx.storage.set(entry.key+'_status',JSON.stringify({s:'fail',msg:'内部预算超时,未完成 runner '+RUNNER_VER,t:Date.now()}));
        }
        else if(oldToday&&/^(运行中|进行中)/.test(String(old.msg||''))){
          // 检查点/占位状态收口:标未跑完,保留已完成步与云贝数,不让汇总一直显示运行中
          ctx.storage.set(entry.key+'_status',JSON.stringify(Object.assign({},old,{msg:String(old.msg).replace(/^(运行中|进行中)/,'未跑完'),t:Date.now()})));
          console.log('[paperclip] '+name+' 预算超时检查点收口'); }
        else console.log('[paperclip] '+name+' 预算超时但保留今日已写状态'); }catch(e){}
    }
    if(entry.kind==='cookie'){ clearLock(); return undefined; }
  }
  if(entry.kind==='cookie'){
    const st=ckState(ctx,entry.key);
    // 两段式抓取 (微博关注列表+签到 / 米游社角色+签到): 两段齐全才算抓到,
    // 只抓到一段不打标记免得挡住第二段; 扫描全能王增量补全中也不算抓完
    const twoStage=entry.key==='weibotalk'||entry.key==='mihoyo';
    const okText=entry.key==='weibotalk' ? /都已就绪|已获取签到/.test(notifyText)
      : entry.key==='mihoyo' ? /全部就绪/.test(notifyText)
      : CK_OK_RE.test(notifyText)&&!/稍后自动补全/.test(notifyText);
    const failText=/失败|❌|🚫/.test(notifyText);
    const force=!!st.forceConsumed;
    // 待重抓/强制重抓时入口跑完且无失败文案也算抓到: token 没变时原脚本静默不发成功通知,
    // 不这样清标记的话待重抓永远清不掉 (两段式除外, 必须等齐全文案)
    if(okText||(!twoStage&&(st.needRecapture||force)&&!failText)){
      const entries=Object.assign({},st.entries||{});
      entries[name]=Date.now();
      // 多入口 pendingEntries 全抓完才清待重抓标记(审计),没抓完的入口继续放行
      let pending=Array.isArray(st.pendingEntries)?st.pendingEntries.filter(n=>n!==name):null;
      if(!pending&&(st.needRecapture||force)){
        const names=Object.keys(REGISTRY).filter(n=>REGISTRY[n].kind==='cookie'&&REGISTRY[n].key===entry.key);
        if(names.length>1) pending=names.filter(n=>n!==name&&!(entries[n]>(st.at||0)));
      }
      if(pending&&pending.length){
        setCkState(ctx,entry.key,Object.assign({},st,{entries,pendingEntries:pending,needRecapture:true}));
      }else{
        const next={captured:Date.now(),entries,attempts:st.attempts||{}};
        if(st.forceConsumed) next.forceConsumed=st.forceConsumed;
        setCkState(ctx,entry.key,next);
      }
    }
    // 抓取脚本可能改写请求/响应, 原样透传
    const v=result.done||{};
    if(ctx.response){
      if(v.response) return {status:v.response.status||ctx.response.status,headers:v.response.headers||ctx.response.headers,body:v.response.body!=null?v.response.body:result.respBody};
      if(result.respBody){ try{ ctx.response.headers.delete('content-length'); ctx.response.headers.delete('content-encoding'); }catch(e){}
        return {status:ctx.response.status||200,headers:ctx.response.headers,body:result.respBody}; }
      return undefined;
    }
    if(v.response) return {status:v.response.status||200,headers:v.response.headers||{},body:v.response.body||''};
    if(result.reqBody) return {body:result.reqBody};
    return undefined;
  }

  if(entry.kind==='report'){
    const v=result.done||{};
    if(v.response) return {status:v.response.status||200,headers:v.response.headers||{'Content-Type':'text/html; charset=utf-8'},body:v.response.body||''};
    return undefined;
  }

  // 检查点收口:本轮已结束但状态还停在运行中/进行中(排空后上游自行$done等),
  // 标未跑完保留已完成信息,不让汇总一直显示运行中
  if(entry.kind==='checkin'||entry.kind==='manual'){
    try{ const cur=JSON.parse(ctx.storage.get(entry.key+'_status')||'null');
      if(cur&&/^(运行中|进行中)/.test(String(cur.msg||'')))
        ctx.storage.set(entry.key+'_status',JSON.stringify(Object.assign({},cur,{msg:String(cur.msg).replace(/^(运行中|进行中)/,'未跑完'),t:Date.now()})));
    }catch(e){}
  }
  // 签到后判定 CK 失效 -> 标记待重抓并通知老板。
  // merge=true 时原脚本只打日志不弹通知, 失效信息只在状态记录里:
  // 主判定看状态 s==='cookie' (原脚本自己判的 CK 问题), 辅判定看 msg/detail 全文正则。
  if(entry.kind==='checkin'||entry.kind==='manual'){
    let sObj=null,detailText='';
    try{ sObj=JSON.parse(ctx.storage.get(entry.key+'_status')||'null'); }catch(e){}
    try{ const d=JSON.parse(ctx.storage.get(entry.key+'_detail')||'null');
      if(d) detailText=String(d.text||d.msg||''); }catch(e){}
    const statusText=sObj?String(sObj.msg||sObj.text||''):'';
    const st=ckState(ctx,entry.key);
    if(sObj&&sObj.s==='ok'){ // s=ok 清待重抓,不判失效(文案带失效字样也不算)
      if(st.needRecapture){ const next=Object.assign({},st); delete next.needRecapture; delete next.pendingEntries; delete next.at;
        setCkState(ctx,entry.key,next); }
      clearLock(); return undefined;
    }
    const hadCk=!!st.captured||(sObj&&sObj.s==='cookie');
    const bad=(sObj&&sObj.s==='none'&&!!st.captured)||(hadCk&&!(sObj&&sObj.s==='none')&&(
      (sObj&&sObj.s==='cookie')||
      CK_BAD_RE.test(stripGuards(notifyText+'\n'+statusText+'\n'+detailText))));
    if(bad&&!st.needRecapture){
      const names=Object.keys(REGISTRY).filter(n=>REGISTRY[n].kind==='cookie'&&REGISTRY[n].key===entry.key);
      setCkState(ctx,entry.key,Object.assign({},st,{captured:st.captured||0,entries:st.entries||{},
        attempts:st.attempts||{},needRecapture:true,at:Date.now(),
        pendingEntries:names.length>1?names:undefined}));
      const ckNk='paperclip_notify_ckbad_'+entry.key+'_'+todayStr();
      let ckNotified=false; try{ ckNotified=!!ctx.storage.get(ckNk); if(!ckNotified)ctx.storage.set(ckNk,'1'); }catch(e){}
      if(!ckNotified) try{ ctx.notify({title:(SWITCHES[entry.key]||name)+' CK 已失效',
        body:'请打开对应 App 进签到/会员页面一次, 自动重抓新 CK',sound:true,duration:8}); }catch(e){}
    }
  }
  clearLock();
  return undefined;
}
