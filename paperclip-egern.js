// Paperclip 签到合集 · Egern 运行器
// 原脚本: MaYIHEI/paperclip (MIT License), 运行时从原仓库拉取原样执行, 本文件只做环境垫片:
// Surge 全局 ($httpClient/$persistentStore/$notification/$done/$request/$response/$argument)
// -> Egern ctx (http/storage/notify/request/response/env)。
// 开关: 模块环境变量里每个脚本一项 (键=英文名), 默认开; 填 # 或 0 或 off 关掉 (定时/手动/抓取都不跑)。
// 默认关 (填 1 或开才启用): cmcc 中国移动 (与老板现有移动模块重叠且脚本全混淆)、
//   sgcc 网上国网/agentrouter (要填账号密码, 与老板规矩冲突, 待老板拍板)、
//   huisheng 惠省 (381KB 混淆+美团指纹重放, 未审完, 待老板拍板)。
// merge: true=统一汇总通知(默认), false=各脚本自己弹。汇总时间: 环境变量 汇总小时/汇总分钟, 默认 11:30。
// CK 自动刷新核对 (2026-12-30): 原脚本自带续期的有 拼多多(galilei refresh)/QQ音乐(refresh_key)/
//   腾讯视频(pbaccess Refresh)/徕芬(refreshToken)/联通(token_online 失效续登) 及顺丰/听听FM/味多美/爱康
//   用长效根凭据现换会话; 其余无刷新接口, 失效标记待重抓 (见下方 CK 规则)。
// 顺序说明: 合集脚本运行时从原仓库拉取原样执行, 内部先刷新还是先签到由原脚本决定, 运行器不改顺序;
//   拼多多/QQ音乐/腾讯/徕芬原脚本是先刷新后签到, 联通是失效才续登。老板现有七模块已改先签到后刷新。
// CK 规则 (老板定): 抓到 CK 后抓取直接跳过、不覆盖、不弹通知; 签到判定 CK 失效时标记待重抓并通知,
//   之后下一次抓取才允许覆盖保存新 CK, 抓到后清除标记。手动强制重抓: 环境变量 重抓_<英文名> 填 1。
const REGISTRY = {"签到汇总": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "summary"}, "123网盘社区签到": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "merge", "kind": "checkin"}, "AgentRouter 签到": {"key": "agentrouter", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/agentrouter/agentrouter.js", "arg": "merge", "kind": "checkin"}, "百度网盘成长值签到": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "merge", "kind": "checkin"}, "北京华联签到": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "merge", "kind": "checkin"}, "高德地图签到": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "merge", "kind": "checkin"}, "哈啰签到": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "merge", "kind": "checkin"}, "爱康签到": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "merge", "kind": "checkin"}, "海底捞签到": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "merge", "kind": "checkin"}, "惠省红包墙领券": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.js", "arg": "merge", "kind": "checkin"}, "徕芬签到": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "merge", "kind": "checkin"}, "灵狐灵购签到": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "merge", "kind": "checkin"}, "林里签到": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "merge", "kind": "checkin"}, "龙德广场签到": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "merge", "kind": "checkin"}, "龙湖天街签到": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "merge", "kind": "checkin"}, "龙湖天街 App 签到": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "merge", "kind": "checkin"}, "名创优品签到": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "merge", "kind": "checkin"}, "米游社签到": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.js", "arg": "merge", "kind": "checkin"}, "NodeSeek 签到": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.js", "arg": "merge", "kind": "checkin"}, "泡泡玛特签到": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐每日任务": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐定时金币": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐红包雨": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "扫描全能王抽奖": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.js", "arg": "merge", "kind": "checkin"}, "什么值得买签到": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "merge", "kind": "checkin"}, "拼多多签到": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "merge", "kind": "checkin"}, "中国联通签到": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "merge", "kind": "checkin"}, "顺丰速运签到": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "merge", "kind": "checkin"}, "腾讯视频签到": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "merge", "kind": "checkin"}, "听听FM 签到": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "merge", "kind": "checkin"}, "途虎养车签到": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "merge", "kind": "checkin"}, "万达电影签到": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.js", "arg": "merge", "kind": "checkin"}, "网上国网签到": {"key": "sgcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sgcc/sgcc.js", "arg": "merge", "kind": "checkin"}, "网易云签到": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "merge", "kind": "checkin"}, "微博超话签到": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.js", "arg": "merge", "kind": "checkin"}, "味多美签到": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "merge", "kind": "checkin"}, "WPS 签到与福利": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.js", "arg": "merge", "kind": "checkin"}, "小黑盒签到": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "merge", "kind": "checkin"}, "小米抽奖签到": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "merge", "kind": "checkin"}, "小米商城签到": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.js", "arg": "merge", "kind": "checkin"}, "小米有品签到": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "merge", "kind": "checkin"}, "一点万象签到": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.js", "arg": "merge", "kind": "checkin"}, "影视飓风签到": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "merge", "kind": "checkin"}, "中国移动签到": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "merge", "kind": "checkin"}, "追觅签到": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "merge", "kind": "checkin"}, "签到战报": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "report"}, "123网盘社区签到·手动": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "merge", "kind": "manual"}, "AgentRouter 签到·手动": {"key": "agentrouter", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/agentrouter/agentrouter.js", "arg": "merge", "kind": "manual"}, "百度网盘成长值签到·手动": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "merge", "kind": "manual"}, "北京华联签到·手动": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "merge", "kind": "manual"}, "高德地图签到·手动": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "merge", "kind": "manual"}, "哈啰签到·手动": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "merge", "kind": "manual"}, "爱康签到·手动": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "merge", "kind": "manual"}, "海底捞签到·手动": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "merge", "kind": "manual"}, "惠省红包墙领券·手动": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.js", "arg": "merge", "kind": "manual"}, "徕芬签到·手动": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "merge", "kind": "manual"}, "灵狐灵购签到·手动": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "merge", "kind": "manual"}, "林里签到·手动": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "merge", "kind": "manual"}, "龙德广场签到·手动": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "merge", "kind": "manual"}, "龙湖天街签到·手动": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "merge", "kind": "manual"}, "龙湖天街 App 签到·手动": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "merge", "kind": "manual"}, "名创优品签到·手动": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "merge", "kind": "manual"}, "米游社签到·手动": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.js", "arg": "merge", "kind": "manual"}, "NodeSeek 签到·手动": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.js", "arg": "merge", "kind": "manual"}, "泡泡玛特签到·手动": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "merge", "kind": "manual"}, "QQ 音乐·手动": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "manual"}, "扫描全能王抽奖·手动": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.js", "arg": "merge", "kind": "manual"}, "什么值得买签到·手动": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "merge", "kind": "manual"}, "拼多多签到·手动": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "merge", "kind": "manual"}, "中国联通签到·手动": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "merge", "kind": "manual"}, "顺丰速运签到·手动": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "merge", "kind": "manual"}, "腾讯视频签到·手动": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "merge", "kind": "manual"}, "听听FM 签到·手动": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "merge", "kind": "manual"}, "途虎养车签到·手动": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "merge", "kind": "manual"}, "万达电影签到·手动": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.js", "arg": "merge", "kind": "manual"}, "网上国网签到·手动": {"key": "sgcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sgcc/sgcc.js", "arg": "merge", "kind": "manual"}, "网易云签到·手动": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "merge", "kind": "manual"}, "微博超话签到·手动": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.js", "arg": "merge", "kind": "manual"}, "味多美签到·手动": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "merge", "kind": "manual"}, "WPS 签到与福利·手动": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.js", "arg": "merge", "kind": "manual"}, "小黑盒签到·手动": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "merge", "kind": "manual"}, "小米抽奖签到·手动": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "merge", "kind": "manual"}, "小米商城签到·手动": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.js", "arg": "merge", "kind": "manual"}, "小米有品签到·手动": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "merge", "kind": "manual"}, "一点万象签到·手动": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.js", "arg": "merge", "kind": "manual"}, "影视飓风签到·手动": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "merge", "kind": "manual"}, "中国移动签到·手动": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "merge", "kind": "manual"}, "追觅签到·手动": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "merge", "kind": "manual"}, "签到汇总·手动": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "summary_manual"}, "Paperclip签到汇总": {"key": "summary", "url": "", "arg": "", "kind": "widget"}, "微博超话 Cookie": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.cookie.js", "arg": "", "kind": "cookie"}, "腾讯视频 Cookie": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "", "kind": "cookie"}, "米游社 Cookie": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.cookie.js", "arg": "", "kind": "cookie"}, "一点万象 Cookie": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.cookie.js", "arg": "", "kind": "cookie"}, "小米商城 Cookie": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.cookie.js", "arg": "", "kind": "cookie"}, "小米抽奖 Cookie": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "", "kind": "cookie"}, "有品 Cookie": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "", "kind": "cookie"}, "龙湖App Cookie": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "", "kind": "cookie"}, "QQ音乐 Cookie": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "", "kind": "cookie"}, "万达电影 Cookie": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.cookie.js", "arg": "", "kind": "cookie"}, "听听FM Cookie": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "", "kind": "cookie"}, "WPS Cookie": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.cookie.js", "arg": "", "kind": "cookie"}, "扫描全能王 Cookie": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.cookie.js", "arg": "", "kind": "cookie"}, "追觅 Cookie": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "", "kind": "cookie"}, "灵狐灵购 Cookie": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "", "kind": "cookie"}, "NodeSeek Cookie": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.cookie.js", "arg": "", "kind": "cookie"}, "123社区 Cookie": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "", "kind": "cookie"}, "百度网盘 Cookie": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "", "kind": "cookie"}, "徕芬 Cookie": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "", "kind": "cookie"}, "顺丰速运 Cookie": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "", "kind": "cookie"}, "网易云 Cookie": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "", "kind": "cookie"}, "高德地图 Cookie": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "", "kind": "cookie"}, "高德地图 Cookie 2": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "", "kind": "cookie"}, "哈啰 Cookie": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "", "kind": "cookie"}, "爱康 Cookie": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "", "kind": "cookie"}, "什么值得买 Cookie": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "", "kind": "cookie"}, "拼多多 Cookie": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie 2": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie 3": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie 2": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie 3": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "小黑盒 Cookie": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "", "kind": "cookie"}, "泡泡玛特 Cookie": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "", "kind": "cookie"}, "途虎养车 Cookie": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "", "kind": "cookie"}, "海底捞 Cookie": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "", "kind": "cookie"}, "惠省红包墙 Cookie": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.cookie.js", "arg": "", "kind": "cookie"}, "名创优品 Cookie": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "", "kind": "cookie"}, "北京华联 Cookie": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "", "kind": "cookie"}, "龙德广场 Cookie": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "", "kind": "cookie"}, "龙湖天街 Cookie": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "", "kind": "cookie"}, "味多美 Cookie": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "", "kind": "cookie"}, "林里 Cookie": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "", "kind": "cookie"}, "影视飓风 Cookie": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "", "kind": "cookie"}};
const SWITCHES = {"pan1": "123网盘社区签到", "agentrouter": "AgentRouter 签到", "baidunetdisk": "百度网盘成长值签到", "bhg": "北京华联签到", "amap": "高德地图签到", "hellobike": "哈啰签到", "ikang": "爱康签到", "haidilao": "海底捞签到", "huisheng": "惠省红包墙领券", "laifen": "徕芬签到", "linghu": "灵狐灵购签到", "linli": "林里签到", "longde": "龙德广场签到", "lhtj": "龙湖天街签到", "lhtj_app": "龙湖天街 App 签到", "miniso": "名创优品签到", "mihoyo": "米游社签到", "nodeseek": "NodeSeek 签到", "ppmt": "泡泡玛特签到", "qqmusic": "QQ 音乐", "camscanner": "扫描全能王抽奖", "smzdm": "什么值得买签到", "pinduoduo": "拼多多签到", "unicom": "中国联通签到", "sfexpress": "顺丰速运签到", "tenvideo": "腾讯视频签到", "tingtingfm": "听听FM 签到", "tuhu": "途虎养车签到", "wanda": "万达电影签到", "sgcc": "网上国网签到", "netease": "网易云签到", "weibotalk": "微博超话签到", "wedome": "味多美签到", "wps": "WPS 签到与福利", "heybox": "小黑盒签到", "milottery": "小米抽奖签到", "mishop": "小米商城签到", "youpin": "小米有品签到", "newmixc": "一点万象签到", "youzan": "影视飓风签到", "cmcc": "中国移动签到", "dreame": "追觅签到"};

function envOf(ctx,k){ try{ const v=ctx.env&&ctx.env[k]; return v==null?'':String(v); }catch(e){ return ''; } }
const DEFAULT_OFF={cmcc:1,sgcc:1,agentrouter:1,huisheng:1,pinduoduo:1,tenvideo:1}; // 拼多多/腾讯与现有模块重复默认关,填1开
function disabled(ctx,key){
  if(!key||key==='summary') return false;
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
const CK_BAD_RE=/CK\s*(已)?(失效|过期|无效)|Cookie\s*(可能)?(已)?(失效|过期|无效|解析失败|不完整|格式错误)|token\s*(已)?(失效|过期|无效)|openid\s*(已)?失效|会话(密钥)?\s*(已)?失效|s_k\s*(已)?过期|刷新\s*vusession\s*失败|缺\s*refresh_token|用户信息失效|请求已过期|not\s*login|未登录|重新登录|需要去登录|登录(态|状态)?\s*(已)?(失效|过期)|凭证(已)?(失效|过期)|重抓|请重新抓|重新抓取|重新触发抓取|重新打开页面抓取|重新获取\s*Cookie|重进[^，。\n]{0,10}抓取|重新进入[^，。\n]{0,10}抓取/i;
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
  if(entry.key==='qqmusic') return 540000; // 原脚本1200秒设计,模块600封顶;定时/红包搭车每日全量也要够
  if(entry.key==='netease') return 240000;
  if(entry.key==='cmcc') return 300000;
  if(entry.key==='sgcc') return 120000;
  if(['wps','milottery','agentrouter'].includes(entry.key)) return 400000;
  return 200000;
}
async function runOriginal(ctx,entry,hooks,name){
  // 2026-12-31 真机「腾讯视频 Cookie」超时: 每次运行联网拉原脚本, 拉取上限 60 秒
  // 与模块 timeout 60 秒叠满, 网慢就被终止。改: 拉取限时 15 秒 + 成功后存缓存,
  // 拉不到/超时用上次缓存原样跑, 抓 CK 不再被拉脚本拖死。
  const cacheKey='paperclip_script_cache_'+entry.key+'_'+entry.kind;
  const cacheAtKey=cacheKey+'_at';
  const CACHE_TTL_MS=24*3600*1000; // 缓存过期刷新: 抓凭证/汇总缓存存满24小时重拉上游, 拉不到用旧缓存不挂
  let code='';
  // 抓取类缓存优先: 2026-12-31 网易云 Cookie 抓成功后又超时, 根因之一是每次抓取都联网
  // 拉原脚本, App 一串请求触发多个抓取实例叠着等网络。已有缓存直接用缓存跑, 不联网;
  // 没缓存才拉, 拉取限时 10 秒。签到类仍联网拉最新版, 拉不到用缓存。
  const cacheFirst=entry.kind==='cookie'||entry.kind==='summary'||entry.kind==='summary_manual'||entry.kind==='report'||name==='QQ 音乐定时金币'||name==='QQ 音乐红包雨';
  if(cacheFirst){ try{
    const cached=ctx.storage.get(cacheKey)||'';
    const cachedAt=Number(ctx.storage.get(cacheAtKey)||0);
    // 未过期才直接用缓存; 过期/无时间戳(旧缓存)走下面重拉, 拉失败再回退旧缓存
    if(cached&&cached.length>=50&&cachedAt&&Date.now()-cachedAt<CACHE_TTL_MS) code=cached;
  }catch(e){} }
  if(!code||code.length<50){
    try{
      code=await Promise.race([
        (async()=>{ const resp=await ctx.http.get(entry.url,{timeout:10000,redirect:'follow'});
          if(resp.status>=400) throw new Error('拉取原脚本 HTTP '+resp.status); return await resp.text(); })(),
        new Promise((_,rej)=>setTimeout(()=>rej(new Error('拉取原脚本超时')),12000))
      ]);
      if(code&&code.length>=50){ try{ ctx.storage.set(cacheKey,code); ctx.storage.set(cacheAtKey,String(Date.now())); }catch(e){} }
    }catch(e){ code=''; }
  }
  if(!code||code.length<50){
    try{ code=ctx.storage.get(cacheKey)||''; }catch(e){}
  }
  if(!code||code.length<50) throw new Error('拉取原脚本失败且无缓存');
  let doneVal, doneResolve;
  const donePromise=new Promise(r=>{doneResolve=r;});
  // header 大小写各引擎不一, 原样保留再补一份小写键, 脚本按哪种大小写取都能拿到
  const hdrs=h=>{ const o={}; try{ if(h&&h.forEach)h.forEach((v,k)=>{o[k]=v;}); }catch(e){}
    try{ Object.keys(h||{}).forEach(k=>{ if(typeof h[k]==='string')o[k]=h[k]; }); }catch(e){}
    Object.keys(o).forEach(k=>{ const lk=k.toLowerCase(); if(!(lk in o))o[lk]=o[k]; }); return o; };
  let reqBody='', respBody='';
  const readText=async obj=>{ try{ return await Promise.race([obj.text(),
    new Promise(r=>setTimeout(()=>r(''),5000))]); }catch(e){ return ''; } };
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
  G.$persistentStore={
    read:k=>{ try{
      if(entry.key==='summary'&&/_status$/.test(k)){ const kk=k.replace(/_status$/,'');
        if(SWITCHES[kk]&&disabled(ctx,kk)) return ''; }
      const v=ctx.storage.get(k); return v==null?'':v; }catch(e){ return ''; } },
    write:(v,k)=>{ try{ ctx.storage.set(k,String(v)); return true; }catch(e){ return false; } } };
  const postNotify=(t,s2,b)=>{
      const text=[t,s2,b].filter(Boolean).join(' ');
      if(hooks&&hooks.onNotify) hooks.onNotify(text);
      try{ ctx.notify({title:String(t||''),subtitle:String(s2||''),body:String(b||''),sound:true,duration:8}); }catch(e){}
      // 抓取已报成功就别再等原脚本收尾: 有些脚本成功后还挂着异步请求不调 $done,
      // 等满内部兜底会被 Egern 终止报超时 (网易云 07:35 成功、07:36 超时即此类叠加)。
      // 成功文案出现后 1 秒宽限即自行收尾, 宽限内原脚本正常 $done 不受影响。
      if(entry.kind==='cookie'&&CK_OK_RE.test(text)&&!/稍后自动补全/.test(text))
        setTimeout(()=>doneResolve(doneVal||{}),1000);
      // 汇总/手动已弹结果通知却不调 $done (汇总 11:30 出结果、后续仍挂) -> 2 秒宽限强制收尾
      if(entry.kind==='summary'||entry.kind==='summary_manual')
        setTimeout(()=>doneResolve(doneVal||{}),2000);
    };
  G.$notification={ post:postNotify };
  G.$notify=postNotify;
  const send=(method,req,cb)=>{
    let called=false; const once=(...a)=>{ if(!called){called=true;cb(...a);} };
    (async()=>{
      try{
        const r=typeof req==='string'?{url:req}:(req||{});
        // 单次请求整体限时封顶 20 秒 (含读 body): 只给 http 设 timeout 挡不住
        // resp.text() 挂起, 原脚本回调永不触发 -> 挂满内部预算被终止。
        const cap=Math.min(20000,(r.timeout?(r.timeout>1000?r.timeout:r.timeout*1000):20000));
        const opts={headers:r.headers||{},timeout:cap,
                    redirect:r['auto-redirect']===false?'manual':'follow'};
        if(r.body!=null) opts.body=typeof r.body==='string'?r.body:JSON.stringify(r.body);
        const fn=ctx.http[method.toLowerCase()]||ctx.http.get;
        const out=await Promise.race([
          (async()=>{ const resp2=await fn.call(ctx.http,r.url,opts);
            const data=await resp2.text();
            return {status:resp2.status,statusCode:resp2.status,headers:hdrs(resp2.headers),body:data}; })(),
          new Promise((_,rej)=>setTimeout(()=>rej(new Error('请求超时')),cap+1000))
        ]);
        once(null,out,out.body);
      }catch(e){ once(String((e&&e.message)||e),null,null); }
    })();
  };
  G.$httpClient={ get:(req,cb)=>send('GET',req,cb), post:(req,cb)=>send('POST',req,cb),
                  put:(req,cb)=>send('PUT',req,cb), delete:(req,cb)=>send('DELETE',req,cb),
                  head:(req,cb)=>send('HEAD',req,cb), patch:(req,cb)=>send('PATCH',req,cb) };
  G.$done=v=>{ doneVal=v||{}; doneResolve(doneVal); };
  // 原脚本为顶层语句 + 异步回调, eval 后等 $done; 超时按入口类型兜底
  // 内部兜底必须小于模块 timeout, 否则先被 Egern 终止报超时 (海底捞 7:23 跑满 300 秒即此因):
  // 抓取模块 120 秒 -> 内部 45 秒先收尾 (抓取本应秒级完成); 战报 100 秒; 签到多为 300 秒 -> 内部 260 秒
  const timeoutMs=budgetMs(entry,name);
  let timer; const timeoutPromise=new Promise(r=>{ timer=setTimeout(()=>r({__timeout:true}),timeoutMs); });
  (0,eval)(code);
  const v=await Promise.race([donePromise,timeoutPromise]);
  clearTimeout(timer);
  return {done:v,reqBody,respBody};
}

function widget(ctx){
  const refreshAfter=new Date(Date.now()+3600*1000).toISOString();
  let reg={}; try{ reg=JSON.parse(ctx.storage.get('checkin_registry')||'{}')||{}; }catch(e){}
  const lines=[]; let ok=0,bad=0,need=0;
  for(const k of Object.keys(SWITCHES)){
    if(disabled(ctx,k)) continue;
    let st=null; try{ st=JSON.parse(ctx.storage.get(k+'_status')||'null'); }catch(e){}
    const ck=ckState(ctx,k);
    if(ck.needRecapture){ need++; lines.push('🔁 '+SWITCHES[k]+' CK失效待重抓'); }
    else if(st&&(st.msg||st.text)){ const first=String(st.msg||st.text).split('\n')[0].slice(0,40);
      if(st.s==='ok'||/成功|已签|✅/.test(first)) ok++; else if(st.s==='cookie'||st.s==='fail'||/失败|❌|失效/.test(first)) bad++;
      lines.push(SWITCHES[k]+' '+first); }
  }
  const head={type:'stack',direction:'row',alignItems:'center',gap:8,children:[
    {type:'stack',direction:'row',width:18,height:18,borderRadius:5,backgroundColor:'#34C759',children:[{type:'spacer'}]},
    {type:'text',text:'Paperclip 签到汇总',font:{size:16,weight:'bold'},textColor:'#1C1C1E',maxLines:1},
    {type:'spacer'},
    {type:'stack',direction:'row',alignItems:'center',padding:[5,11,5,11],borderRadius:999,backgroundColor:'#FFFFFF',
     children:[{type:'text',text:'成功 '+ok+' · 失败 '+bad+' · 待重抓 '+need,font:{size:13,weight:'bold'},textColor:'#1C1C1E',maxLines:1}]}]};
  const body=(lines.length?lines.slice(0,8):['还没有签到记录, 先抓 CK 再等定时签到'])
    .map(t=>({type:'text',text:t,font:{size:14,weight:'semibold'},textColor:'#1C1C1E',maxLines:1,minScale:0.8}));
  const card={type:'stack',direction:'column',flex:1,gap:6,alignItems:'start',padding:[12,14,12,14],
    borderRadius:20,backgroundColor:'#FFFFFF',shadowColor:'#00000014',shadowRadius:6,
    shadowOffset:{x:0,y:2},children:body};
  return {type:'widget',backgroundColor:'#F2F2F7',refreshAfter,padding:10,gap:8,
    children:[head,{type:'stack',direction:'row',gap:8,alignItems:'center',children:[card]}]};
}

export default async function(ctx){
  const name=(ctx.script&&ctx.script.name)||'';
  const entry=REGISTRY[name];
  if(!entry){ console.log('[paperclip] 未知脚本名 '+name); return undefined; }
  if(entry.kind==='widget') return widget(ctx);
  if(disabled(ctx,entry.key)) return undefined;

  // 汇总定时: 每分钟醒来, 到设定时间后今天只跑一次 (错过自动补)
  if(entry.kind==='summary'&&ctx.cron){
    const h=parseInt(envOf(ctx,'汇总小时'),10), m=parseInt(envOf(ctx,'汇总分钟'),10);
    const sh=(h>=0&&h<=23)?h:11, sm=(m>=0&&m<=59)?m:30;
    const n=new Date();
    if(n.getHours()*60+n.getMinutes()<sh*60+sm) return undefined;
    let last=''; try{ last=ctx.storage.get('paperclip_summary_date')||''; }catch(e){}
    if(last===todayStr()) return undefined;
    try{ ctx.storage.set('paperclip_summary_date',todayStr()); }catch(e){}
  }

  // CK 已抓到且未失效: 抓取直接跳过, 不覆盖不弹通知。
  // 按抓取入口分别记时间: 多入口脚本 (高德 replay/联通登录响应/移动多入口等)
  // 每个入口各抓一次, 先抓到的不挡后抓的; 失效标记之后, 旧入口才允许重抓。
  if(entry.kind==='cookie'){
    const st=ckState(ctx,entry.key);
    const force=envOf(ctx,'重抓_'+entry.key).trim()==='1';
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
    if(Date.now()-attemptAt<120000) return undefined;
    const attempts=Object.assign({},st.attempts||{}); attempts[name]=Date.now();
    setCkState(ctx,entry.key,Object.assign({},st,{attempts}));
  }

  // 叠跑锁 + 高频入口节流: QQ定时金币 cron 每分钟、哈啰每5分钟、汇总每分钟醒来,
  // 上一轮没收尾下一轮又起, 叠着挂满被终止报超时 (定时金币约6分钟一条整天)。
  // 同名入口上一轮未结束 (锁龄<预算+60秒) 直接跳过; 定时金币两次尝试至少隔5分钟;
  // 今日已有成功状态且30分钟内跑过定时金币也跳过。手动入口不受节流、只受锁。
  const lockKey='paperclip_run_lock_'+entry.key, attKey='paperclip_last_attempt_'+name;
  let lockTs=0;
  if(entry.kind!=='cookie'&&entry.kind!=='report'){
    let prevLock=0,lastAtt=0;
    try{ prevLock=Number(ctx.storage.get(lockKey)||0); lastAtt=Number(ctx.storage.get(attKey)||0); }catch(e){}
    const nowMs=Date.now();
    if(prevLock&&nowMs-prevLock<budgetMs(entry,name)+60000&&nowMs>=prevLock) return undefined;
    if(name==='QQ 音乐定时金币'&&entry.kind==='checkin'){
      if(lastAtt&&nowMs-lastAtt<300000) return undefined;
    }
    lockTs=nowMs;
    try{ ctx.storage.set(lockKey,String(lockTs)); ctx.storage.set(attKey,String(lockTs)); }catch(e){}
  }
  const clearLock=()=>{ if(lockTs){ try{
    if(Number(ctx.storage.get(lockKey)||0)===lockTs) ctx.storage.set(lockKey,'0'); }catch(e){} } };

  let notifyText='';
  const hooks={onNotify:t=>{ notifyText+='\n'+t; }};
  let result;
  try{ result=await runOriginal(ctx,entry,hooks,name); }
  catch(e){
    clearLock();
    console.log('[paperclip] '+name+' 异常 '+((e&&e.message)||e));
    if(entry.kind!=='cookie'){ try{ ctx.notify({title:name,body:'执行异常: '+String((e&&e.message)||e).slice(0,160),sound:true,duration:8}); }catch(_){} }
    return undefined;
  }

  if(result.done&&result.done.__timeout){
    console.log('[paperclip] '+name+' 内部预算超时收尾');
    if(entry.kind==='checkin'||entry.kind==='manual'){
      try{ ctx.storage.set(entry.key+'_status',JSON.stringify({s:'fail',msg:'内部预算超时,未完成',t:Date.now()})); }catch(e){}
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
    const force=envOf(ctx,'重抓_'+entry.key).trim()==='1';
    // 待重抓/强制重抓时入口跑完且无失败文案也算抓到: token 没变时原脚本静默不发成功通知,
    // 不这样清标记的话待重抓永远清不掉 (两段式除外, 必须等齐全文案)
    if(okText||(!twoStage&&(st.needRecapture||force)&&!failText)){
      const entries=Object.assign({},st.entries||{});
      entries[name]=Date.now();
      setCkState(ctx,entry.key,{captured:Date.now(),entries,attempts:st.attempts||{}});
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
    const hadCk=!!st.captured||(sObj&&sObj.s==='cookie');
    const bad=hadCk&&!(sObj&&sObj.s==='none')&&(
      (sObj&&sObj.s==='cookie')||
      CK_BAD_RE.test(stripGuards(notifyText+'\n'+statusText+'\n'+detailText)));
    if(bad&&!st.needRecapture){
      setCkState(ctx,entry.key,{captured:st.captured||0,entries:st.entries||{},
        attempts:st.attempts||{},needRecapture:true,at:Date.now()});
      try{ ctx.notify({title:(SWITCHES[entry.key]||name)+' CK 已失效',
        body:'请打开对应 App 进签到/会员页面一次, 自动重抓新 CK',sound:true,duration:8}); }catch(e){}
    }
  }
  clearLock();
  return undefined;
}
