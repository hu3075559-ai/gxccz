# BUILD-NOTES — gxccz（工序查查站）

Built 2026-11-05（用户当日拍板建站）。数据源：2026-11-04 关键词调研与方向评估
（~/workspace/your_files/gxccz-工序查查站-关键词调研-2026-11-04.md 等），首批 30 词全覆盖：
- 计算器页 /calculator/ 覆盖 #1 加工费计算器、#2 CNC加工费计算器（通用模块）、#3 线切割加工费计算器（面积法模块）
- 工序页 23 个 /gongxu/<slug>/ 覆盖词单其余工序词
- 问答页 4 个 /wenda/<slug>/：激光切割多少钱一米、攻丝多少钱一个孔、CNC加工一个零件多少钱、机械加工报价计算方法

结构：scripts/site_data.py（唯一数据源）→ scripts/build.py 渲染到仓库根。
每工序页：结论先行＋是什么＋计价方式/公式＋参考区间表＋口径声明＋影响因素＋FAQ＋FAQPage JSON-LD。

待办：
1. 用户在 Cloudflare 后台 Add Site: gxccz.cn，并在腾讯云把 NS 改到 CF 分配值；之后 danny 绑 Pages 自定义域（apex＋www）。
2. zone 就绪后做 GSC/Bing 验证并提交 sitemap（meta 已预埋）。
3. 已纳入每日 SEO 体系的工具站周节奏：周二/周五写长尾新页（词须先经用户确认，沿用 approved-keywords 流程）。
4. 联系邮箱未定，/about/ 先留占位；gxccz.com 的 Zoho 邮箱是冷邮件专用，禁止用于本站。
5. 观察期 4–6 周（自正式域名解析起算更准）：看 GSC/百度收录与展现，无量止损、域名恢复挂售。

部署触发：2026-11-05 首推在建项目之前，本次小提交用于触发 Pages 首次构建。

## 2026-11-05 基准域名切换为 pages.dev 试运行（用户当日拍板）

- 用户改定：先用 https://gxccz.pages.dev 跑收录观察期，gxccz.cn 自定义域名后补（zone/NS 仍待用户在 CF 后台处理，见待办 1）。
- 基准 URL 单一配置点：`scripts/site_data.py` 的 `SITE["domain"]`，build.py 全部 canonical/og/sitemap/robots/llms/JSON-LD 都由它生成。本次已由 https://gxccz.cn 改为 https://gxccz.pages.dev 并重建推送。
- 日后绑定 gxccz.cn 自定义域名时：把该值改回 https://gxccz.cn → 跑 `python3 scripts/build.py` → 推送，即完成切回，不要逐文件改。
- 页面页脚与关于页里的「工序查查站 gxccz.cn」为品牌文字提及，非 URL 引用，试运行期保留不动。

## 2026-11-23 canonical 归属主站（用户当日拍板）

- 背景：GSC 来信 gxccz.pages.dev 自 2026-11-21 起有搜索展示，与主站 gxccz.com/gongxu/（hub Worker 代理同一份内容）两边 canonical 各指自己、重复收录分流。
- 处理：build.py 新增常量 C = "https://gxccz.com/gongxu"，仅 canonical、og:url 与面包屑 JSON-LD 的首页/当前页条目改用 C 生成（工序页主站为双层 /gongxu/gongxu/<slug>/）；SITE["domain"]（D）保持 pages.dev 不动——sitemap/robots/llms 仍用 D，因为 hub Worker 的 sitemap 合并按 origin 前缀匹配 D 的 loc，改 D 会让工序页从主站 sitemap 掉出去。主站侧 Worker 的 canonical 改写对新值自动变成 no-op，主站输出不变。
- 不要把 C 改回 D，也不要把 D 改成 gxccz.com/gongxu（两个变量分工不同）。

## 2026-12-09 并入 7 个中文工具（源码自持 + 独立 SEO 配置）

- 背景：daihuo/jianli/jingyu/srt/wenan/xuanti/zhuanxie 7 个工具此前只有海外服务器 129.146.163.57 的 gxccz-com 站点有一份源码，无 Git、无 COS 覆盖。本次从该服务器取回（排除 .bak-* / .zip 冗余），原样并入本仓根目录。
- 属性：这 7 页与 gongxu 不同——不走 build.py 生成，是静态 HTML + assets，canonical 已为 https://gxccz.com/<slug>/，对外 URL 是单层路径。build.py 只 write 固定文件、不清目录，不会覆盖它们。
- 独立 SEO 配置：每工具一个 `<slug>/meta.json`（title/description/canonical/og/faq 从线上 1:1 提取；keywords.primary/secondary、geo.llms_line/cited_points、ab_group 留空待 DataForSEO 找词后填）。`scripts/build_tools_meta.py` 按各自 meta.json 同步 head，默认 dry-run，--apply 才写；只改非空字段、不碰 body/JS。7 页 dry-run 全部"无变化"即证明不破坏现状。禁止用单一全局模板套 7 页（防关键词串台）。
- 部署链路：加 hub Worker 路由 `gxccz.com/<slug>* -> gxccz-hub-router`，其 ROUTES 的 origin 指向 `https://gxccz.pages.dev/<slug>`（带路径），使单层 URL 正确映射；HTMLRewriter 会自动把 /assets/ 等相对路径加上前缀。SITEMAPS.hub 已含这 7 个 URL，无需改 sitemap。
