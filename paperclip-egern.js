// Paperclip 签到合集 · Egern 运行器
// 原脚本: MaYIHEI/paperclip (MIT License), 运行时从原仓库拉取原样执行, 本文件只做环境垫片:
// Surge 全局 ($httpClient/$persistentStore/$notification/$done/$request/$response/$argument)
// -> Egern ctx (http/storage/notify/request/response/env)。
// 开关: 模块环境变量里每个脚本一项 (键=英文名), 默认开; 填 # 或 0 或 off 关掉 (定时/手动/抓取都不跑)。
// merge: true=统一汇总通知(默认), false=各脚本自己弹。汇总时间: 环境变量 汇总小时/汇总分钟, 默认 11:30。
// CK 规则 (老板定): 抓到 CK 后抓取直接跳过、不覆盖、不弹通知; 签到判定 CK 失效时标记待重抓并通知,
//   之后下一次抓取才允许覆盖保存新 CK, 抓到后清除标记。手动强制重抓: 环境变量 重抓_<英文名> 填 1。
const REGISTRY = {"签到汇总": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "summary"}, "123网盘社区签到": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "merge", "kind": "checkin"}, "AgentRouter 签到": {"key": "agentrouter", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/agentrouter/agentrouter.js", "arg": "merge", "kind": "checkin"}, "百度网盘成长值签到": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "merge", "kind": "checkin"}, "北京华联签到": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "merge", "kind": "checkin"}, "高德地图签到": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "merge", "kind": "checkin"}, "哈啰签到": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "merge", "kind": "checkin"}, "爱康签到": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "merge", "kind": "checkin"}, "海底捞签到": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "merge", "kind": "checkin"}, "惠省红包墙领券": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.js", "arg": "merge", "kind": "checkin"}, "徕芬签到": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "merge", "kind": "checkin"}, "灵狐灵购签到": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "merge", "kind": "checkin"}, "林里签到": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "merge", "kind": "checkin"}, "龙德广场签到": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "merge", "kind": "checkin"}, "龙湖天街签到": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "merge", "kind": "checkin"}, "龙湖天街 App 签到": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "merge", "kind": "checkin"}, "名创优品签到": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "merge", "kind": "checkin"}, "米游社签到": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.js", "arg": "merge", "kind": "checkin"}, "NodeSeek 签到": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.js", "arg": "merge", "kind": "checkin"}, "泡泡玛特签到": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐每日任务": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐定时金币": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "QQ 音乐红包雨": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "checkin"}, "扫描全能王抽奖": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.js", "arg": "merge", "kind": "checkin"}, "什么值得买签到": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "merge", "kind": "checkin"}, "拼多多签到": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "merge", "kind": "checkin"}, "中国联通签到": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "merge", "kind": "checkin"}, "顺丰速运签到": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "merge", "kind": "checkin"}, "腾讯视频签到": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "merge", "kind": "checkin"}, "听听FM 签到": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "merge", "kind": "checkin"}, "途虎养车签到": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "merge", "kind": "checkin"}, "万达电影签到": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.js", "arg": "merge", "kind": "checkin"}, "网上国网签到": {"key": "sgcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sgcc/sgcc.js", "arg": "merge", "kind": "checkin"}, "网易云签到": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "merge", "kind": "checkin"}, "微博超话签到": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.js", "arg": "merge", "kind": "checkin"}, "味多美签到": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "merge", "kind": "checkin"}, "WPS 签到与福利": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.js", "arg": "merge", "kind": "checkin"}, "小黑盒签到": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "merge", "kind": "checkin"}, "小米抽奖签到": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "merge", "kind": "checkin"}, "小米商城签到": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.js", "arg": "merge", "kind": "checkin"}, "小米有品签到": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "merge", "kind": "checkin"}, "一点万象签到": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.js", "arg": "merge", "kind": "checkin"}, "影视飓风签到": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "merge", "kind": "checkin"}, "中国移动签到": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "merge", "kind": "checkin"}, "追觅签到": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "merge", "kind": "checkin"}, "签到战报": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "report"}, "123网盘社区签到·手动": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "merge", "kind": "manual"}, "AgentRouter 签到·手动": {"key": "agentrouter", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/agentrouter/agentrouter.js", "arg": "merge", "kind": "manual"}, "百度网盘成长值签到·手动": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "merge", "kind": "manual"}, "北京华联签到·手动": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "merge", "kind": "manual"}, "高德地图签到·手动": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "merge", "kind": "manual"}, "哈啰签到·手动": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "merge", "kind": "manual"}, "爱康签到·手动": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "merge", "kind": "manual"}, "海底捞签到·手动": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "merge", "kind": "manual"}, "惠省红包墙领券·手动": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.js", "arg": "merge", "kind": "manual"}, "徕芬签到·手动": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "merge", "kind": "manual"}, "灵狐灵购签到·手动": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "merge", "kind": "manual"}, "林里签到·手动": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "merge", "kind": "manual"}, "龙德广场签到·手动": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "merge", "kind": "manual"}, "龙湖天街签到·手动": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "merge", "kind": "manual"}, "龙湖天街 App 签到·手动": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "merge", "kind": "manual"}, "名创优品签到·手动": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "merge", "kind": "manual"}, "米游社签到·手动": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.js", "arg": "merge", "kind": "manual"}, "NodeSeek 签到·手动": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.js", "arg": "merge", "kind": "manual"}, "泡泡玛特签到·手动": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "merge", "kind": "manual"}, "QQ 音乐·手动": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "merge", "kind": "manual"}, "扫描全能王抽奖·手动": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.js", "arg": "merge", "kind": "manual"}, "什么值得买签到·手动": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "merge", "kind": "manual"}, "拼多多签到·手动": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "merge", "kind": "manual"}, "中国联通签到·手动": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "merge", "kind": "manual"}, "顺丰速运签到·手动": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "merge", "kind": "manual"}, "腾讯视频签到·手动": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "merge", "kind": "manual"}, "听听FM 签到·手动": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "merge", "kind": "manual"}, "途虎养车签到·手动": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "merge", "kind": "manual"}, "万达电影签到·手动": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.js", "arg": "merge", "kind": "manual"}, "网上国网签到·手动": {"key": "sgcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sgcc/sgcc.js", "arg": "merge", "kind": "manual"}, "网易云签到·手动": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "merge", "kind": "manual"}, "微博超话签到·手动": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.js", "arg": "merge", "kind": "manual"}, "味多美签到·手动": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "merge", "kind": "manual"}, "WPS 签到与福利·手动": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.js", "arg": "merge", "kind": "manual"}, "小黑盒签到·手动": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "merge", "kind": "manual"}, "小米抽奖签到·手动": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "merge", "kind": "manual"}, "小米商城签到·手动": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.js", "arg": "merge", "kind": "manual"}, "小米有品签到·手动": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "merge", "kind": "manual"}, "一点万象签到·手动": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.js", "arg": "merge", "kind": "manual"}, "影视飓风签到·手动": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "merge", "kind": "manual"}, "中国移动签到·手动": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "merge", "kind": "manual"}, "追觅签到·手动": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "merge", "kind": "manual"}, "签到汇总·手动": {"key": "summary", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/summary/summary.js", "arg": "summary", "kind": "summary_manual"}, "Paperclip签到汇总": {"key": "summary", "url": "", "arg": "", "kind": "widget"}, "微博超话 Cookie": {"key": "weibotalk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/weibotalk/weibotalk.cookie.js", "arg": "", "kind": "cookie"}, "腾讯视频 Cookie": {"key": "tenvideo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tenvideo/tenvideo.js", "arg": "", "kind": "cookie"}, "米游社 Cookie": {"key": "mihoyo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mihoyo/mihoyo.cookie.js", "arg": "", "kind": "cookie"}, "一点万象 Cookie": {"key": "newmixc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/newmixc/newmixc.cookie.js", "arg": "", "kind": "cookie"}, "小米商城 Cookie": {"key": "mishop", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/mishop/mishop.cookie.js", "arg": "", "kind": "cookie"}, "小米抽奖 Cookie": {"key": "milottery", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/milottery/milottery.js", "arg": "", "kind": "cookie"}, "有品 Cookie": {"key": "youpin", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/youpin/youpin.js", "arg": "", "kind": "cookie"}, "龙湖App Cookie": {"key": "lhtj_app", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/lhtj/lhtj.js", "arg": "", "kind": "cookie"}, "QQ音乐 Cookie": {"key": "qqmusic", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/qqmusic/qqmusic.js", "arg": "", "kind": "cookie"}, "万达电影 Cookie": {"key": "wanda", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wanda/wanda.cookie.js", "arg": "", "kind": "cookie"}, "听听FM Cookie": {"key": "tingtingfm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/tingtingfm/tingtingfm.js", "arg": "", "kind": "cookie"}, "WPS Cookie": {"key": "wps", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/wps/wps.cookie.js", "arg": "", "kind": "cookie"}, "扫描全能王 Cookie": {"key": "camscanner", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/camscanner/camscanner.cookie.js", "arg": "", "kind": "cookie"}, "追觅 Cookie": {"key": "dreame", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/dreame/dreame.js", "arg": "", "kind": "cookie"}, "灵狐灵购 Cookie": {"key": "linghu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/linghu/linghu.js", "arg": "", "kind": "cookie"}, "NodeSeek Cookie": {"key": "nodeseek", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/nodeseek/nodeseek.cookie.js", "arg": "", "kind": "cookie"}, "123社区 Cookie": {"key": "pan1", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pan1/pan1.js", "arg": "", "kind": "cookie"}, "百度网盘 Cookie": {"key": "baidunetdisk", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/baidunetdisk/baidunetdisk.js", "arg": "", "kind": "cookie"}, "徕芬 Cookie": {"key": "laifen", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/laifen/laifen.js", "arg": "", "kind": "cookie"}, "顺丰速运 Cookie": {"key": "sfexpress", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/sfexpress/sfexpress.js", "arg": "", "kind": "cookie"}, "网易云 Cookie": {"key": "netease", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/netease/netease.js", "arg": "", "kind": "cookie"}, "高德地图 Cookie": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "", "kind": "cookie"}, "高德地图 Cookie 2": {"key": "amap", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/amap/amap.js", "arg": "", "kind": "cookie"}, "哈啰 Cookie": {"key": "hellobike", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/hellobike/hellobike.js", "arg": "", "kind": "cookie"}, "爱康 Cookie": {"key": "ikang", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/ikang/ikang.js", "arg": "", "kind": "cookie"}, "什么值得买 Cookie": {"key": "smzdm", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/smzdm/smzdm.js", "arg": "", "kind": "cookie"}, "拼多多 Cookie": {"key": "pinduoduo", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/pinduoduo/pinduoduo.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie 2": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国移动 Cookie 3": {"key": "cmcc", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/cmcc/cmcc.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie 2": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "中国联通 Cookie 3": {"key": "unicom", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/unicom/unicom.js", "arg": "", "kind": "cookie"}, "小黑盒 Cookie": {"key": "heybox", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/app/heybox/heybox.js", "arg": "", "kind": "cookie"}, "泡泡玛特 Cookie": {"key": "ppmt", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/ppmt/ppmt.js", "arg": "", "kind": "cookie"}, "途虎养车 Cookie": {"key": "tuhu", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/tuhu/tuhu.js", "arg": "", "kind": "cookie"}, "海底捞 Cookie": {"key": "haidilao", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/haidilao/haidilao.js", "arg": "", "kind": "cookie"}, "惠省红包墙 Cookie": {"key": "huisheng", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/huisheng/huisheng.cookie.js", "arg": "", "kind": "cookie"}, "名创优品 Cookie": {"key": "miniso", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/miniso/miniso.js", "arg": "", "kind": "cookie"}, "北京华联 Cookie": {"key": "bhg", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/bhg/bhg.js", "arg": "", "kind": "cookie"}, "龙德广场 Cookie": {"key": "longde", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/longde/longde.js", "arg": "", "kind": "cookie"}, "龙湖天街 Cookie": {"key": "lhtj", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/lhtj/lhtj.js", "arg": "", "kind": "cookie"}, "味多美 Cookie": {"key": "wedome", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/wedome/wedome.js", "arg": "", "kind": "cookie"}, "林里 Cookie": {"key": "linli", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/linli/linli.js", "arg": "", "kind": "cookie"}, "影视飓风 Cookie": {"key": "youzan", "url": "https://raw.githubusercontent.com/MaYIHEI/paperclip/refs/heads/main/miniprogram/youzan/youzan.js", "arg": "", "kind": "cookie"}};
const SWITCHES = {"pan1": "123网盘社区签到", "agentrouter": "AgentRouter 签到", "baidunetdisk": "百度网盘成长值签到", "bhg": "北京华联签到", "amap": "高德地图签到", "hellobike": "哈啰签到", "ikang": "爱康签到", "haidilao": "海底捞签到", "huisheng": "惠省红包墙领券", "laifen": "徕芬签到", "linghu": "灵狐灵购签到", "linli": "林里签到", "longde": "龙德广场签到", "lhtj": "龙湖天街签到", "lhtj_app": "龙湖天街 App 签到", "miniso": "名创优品签到", "mihoyo": "米游社签到", "nodeseek": "NodeSeek 签到", "ppmt": "泡泡玛特签到", "qqmusic": "QQ 音乐", "camscanner": "扫描全能王抽奖", "smzdm": "什么值得买签到", "pinduoduo": "拼多多签到", "unicom": "中国联通签到", "sfexpress": "顺丰速运签到", "tenvideo": "腾讯视频签到", "tingtingfm": "听听FM 签到", "tuhu": "途虎养车签到", "wanda": "万达电影签到", "sgcc": "网上国网签到", "netease": "网易云签到", "weibotalk": "微博超话签到", "wedome": "味多美签到", "wps": "WPS 签到与福利", "heybox": "小黑盒签到", "milottery": "小米抽奖签到", "mishop": "小米商城签到", "youpin": "小米有品签到", "newmixc": "一点万象签到", "youzan": "影视飓风签到", "cmcc": "中国移动签到", "dreame": "追觅签到"};

function envOf(ctx,k){ try{ const v=ctx.env&&ctx.env[k]; return v==null?'':String(v); }catch(e){ return ''; } }
function disabled(ctx,key){
  if(!key||key==='summary') return false;
  const v=envOf(ctx,key).trim();
  return v==='#'||v==='0'||/^off$/i.test(v)||v==='关';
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
const CK_OK_RE=/Cookie\s*获取成功|获取成功|保存成功|抓取成功/;
const CK_BAD_RE=/CK\s*失效|Cookie\s*失效|登录(态|状态)?(已)?(失效|过期)|凭证(已)?(失效|过期)|需(要)?重抓|重新抓取|重新获取\s*Cookie|请重新登录/;
function todayStr(){ const d=new Date(),z=n=>String(n).padStart(2,'0');
  return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate()); }

async function runOriginal(ctx,entry,hooks){
  const resp=await ctx.http.get(entry.url,{timeout:30000,redirect:'follow'});
  const code=await resp.text();
  if(!code||code.length<50) throw new Error('拉取原脚本失败 HTTP '+resp.status);
  let doneVal, doneResolve;
  const donePromise=new Promise(r=>{doneResolve=r;});
  const hdrs=h=>{ const o={}; try{ if(h&&h.forEach)h.forEach((v,k)=>{o[k]=v;}); }catch(e){}
    try{ Object.keys(h||{}).forEach(k=>{ if(typeof h[k]==='string')o[k]=h[k]; }); }catch(e){} return o; };
  let reqBody='', respBody='';
  if(ctx.request){ try{ reqBody=await ctx.request.text(); }catch(e){} }
  if(ctx.response){ try{ respBody=await ctx.response.text(); }catch(e){} }
  const G=globalThis;
  G.$argument = entry.arg==='summary' ? summaryArg(ctx)
              : entry.arg==='merge' ? ('merge='+(mergeOn(ctx)?'true':'false')) : '';
  G.$environment={'surge-version':'Egern-compat'};
  if(ctx.request) G.$request={url:String(ctx.request.url||''),method:ctx.request.method||'GET',
                 headers:hdrs(ctx.request.headers),body:reqBody}; else delete G.$request;
  if(ctx.response) G.$response={status:ctx.response.status,headers:hdrs(ctx.response.headers),body:respBody};
  else delete G.$response;
  G.$persistentStore={
    read:k=>{ try{ const v=ctx.storage.get(k); return v==null?null:v; }catch(e){ return null; } },
    write:(v,k)=>{ try{ ctx.storage.set(k,String(v)); return true; }catch(e){ return false; } } };
  G.$notification={ post:(t,s,b,opts)=>{
      const text=[t,s,b].filter(Boolean).join(' ');
      if(hooks&&hooks.onNotify) hooks.onNotify(text);
      try{ ctx.notify({title:String(t||''),subtitle:String(s||''),body:String(b||''),sound:true,duration:8}); }catch(e){}
    } };
  const send=(method,req,cb)=>{
    (async()=>{
      try{
        const r=typeof req==='string'?{url:req}:(req||{});
        const opts={headers:r.headers||{},timeout:(r.timeout?r.timeout*1000:30000),
                    redirect:r['auto-redirect']===false?'manual':'follow'};
        if(r.body!=null) opts.body=typeof r.body==='string'?r.body:JSON.stringify(r.body);
        const fn=ctx.http[method.toLowerCase()]||ctx.http.get;
        const resp2=await fn.call(ctx.http,r.url,opts);
        const data=await resp2.text();
        const out={status:resp2.status,statusCode:resp2.status,headers:hdrs(resp2.headers),body:data};
        cb(null,out,data);
      }catch(e){ cb(String((e&&e.message)||e),null,null); }
    })();
  };
  G.$httpClient={ get:(req,cb)=>send('GET',req,cb), post:(req,cb)=>send('POST',req,cb),
                  put:(req,cb)=>send('PUT',req,cb), delete:(req,cb)=>send('DELETE',req,cb),
                  head:(req,cb)=>send('HEAD',req,cb), patch:(req,cb)=>send('PATCH',req,cb) };
  G.$done=v=>{ doneVal=v||{}; doneResolve(doneVal); };
  // 原脚本为顶层语句 + 异步回调, eval 后等 $done; 超时按入口类型兜底
  const timeoutMs=(entry.kind==='cookie'||entry.kind==='report')?25000:280000;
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
    else if(st&&st.text){ const first=String(st.text).split('\n')[0].slice(0,40);
      if(/成功|已签|✅/.test(first)) ok++; else if(/失败|❌|失效/.test(first)) bad++;
      lines.push(first); }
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

  // CK 已抓到且未失效: 抓取直接跳过, 不覆盖不弹通知
  if(entry.kind==='cookie'){
    const st=ckState(ctx,entry.key);
    const force=envOf(ctx,'重抓_'+entry.key).trim()==='1';
    if(st.captured&&!st.needRecapture&&!force) return undefined;
  }

  let notifyText='';
  const hooks={onNotify:t=>{ notifyText+='\n'+t; }};
  let result;
  try{ result=await runOriginal(ctx,entry,hooks); }
  catch(e){
    console.log('[paperclip] '+name+' 异常 '+((e&&e.message)||e));
    if(entry.kind!=='cookie'){ try{ ctx.notify({title:name,body:'执行异常: '+String((e&&e.message)||e).slice(0,160),sound:true,duration:8}); }catch(_){} }
    return undefined;
  }

  if(entry.kind==='cookie'){
    if(CK_OK_RE.test(notifyText)){
      setCkState(ctx,entry.key,{captured:Date.now()});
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

  // 签到后判定 CK 失效: 通知文本或状态记录命中失效类文案 -> 标记待重抓并通知老板
  if(entry.kind==='checkin'||entry.kind==='manual'){
    let statusText='';
    try{ const s=JSON.parse(ctx.storage.get(entry.key+'_status')||'null'); if(s&&s.text) statusText=String(s.text); }catch(e){}
    if(CK_BAD_RE.test(notifyText+'\n'+statusText)){
      const st=ckState(ctx,entry.key);
      if(!st.needRecapture){
        setCkState(ctx,entry.key,{captured:st.captured||0,needRecapture:true,at:Date.now()});
        try{ ctx.notify({title:(SWITCHES[entry.key]||name)+' CK 已失效',
          body:'请打开对应 App 进签到/会员页面一次, 自动重抓新 CK',sound:true,duration:8}); }catch(e){}
      }
    }
  }
  return undefined;
}
