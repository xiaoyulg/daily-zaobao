# 每日枣报 · 运行状态（跨端单一事实源）

> 最近更新：2026-12-27 13:50（北京时间）
> 约定：任何对话、任何客户端要改「进展/状态」，请更新本文件并提交到 main；不要只写在本机记忆或某一个对话里。

## 一句话结论（当前有效）

**出报 = WorkBuddy 云端任务 `cloud:15846495`（ACTIVE，每日北京 12:00，云端沙箱，不依赖本机）生成并原子提交 → Cloudflare Workers Builds 自动部署 → push 触发 `mail-on-push.yml` 投递邮件；另设「13:00 防静默断更巡检」，由 Cloudflare Worker Cron 独立执行，缺稿直接发告警邮件。全程零 Copilot、不经过本机、不依赖 GitHub Actions 的 `schedule`。**

## 当前链路（2026-12-20 16:55 起）

1. **生成+发布**：`cloud:15846495` 读 `/api/rules/current`（现行 V4.6）→ 多源取材写 10 条 → `validate.py` 33 项硬闸门 → GitHub Git Data API 原子提交 `posts/<D>.json` + `posts/index.json` → 验证站点 200。**prompt 开头已加「发布令牌预检」**：解内嵌 base64 PAT → `GET /user` 与 `GET repos/.../git/ref/heads/main`，401/403 或无 `repo` scope 立即终止并明说原因，不再花步骤找凭据；prompt 明示内嵌 PAT 为唯一凭据（禁用 github-connector `get_token.sh`、本地文件、其他环境变量），且本任务不发信、不找发信工具。
2. **防静默断更告警（新增，独立于出稿）**：`worker.js` + `wrangler.jsonc` 的 Cloudflare Cron `0 5 * * *`（UTC 05:00 = 北京 13:00）→ 检查 `https://zaobao.sdgzu.edu.kg/posts/<D>.json`（兜底 GitHub API），要求 `date==D` 且 10 条；已上线静默退出；未上线则用 `send_email` 绑定（`SEND_EMAIL`，收件人固定 `huzhou571@outlook.com`，不落密钥）发《【告警】今日《每日枣报》13:00 仍未出稿》，KV `deadman:alert:<D>` 去重（TTL 3 天）。**为何是 13:00 不是 12:30**：历史出稿 12:07–12:53，12:30 会在约 1/4 的天误报。手动验证：`GET /api/monitor/check?key=<SUB_KEY>&dry=1`（只看不上报）、`&test=1` 发测试告警（限 1 次/小时）。
3. **邮件投递**：`.github/workflows/mail-on-push.yml`（push 新增 `posts/YYYY-MM-DD.json` 触发，validate → 等站点 200 → `cloud-gen/send_mail.py` 只投 verified 订阅者；支持 `workflow_dispatch` 手动补投）。
4. **手动/备份巡检**：`.github/workflows/check-daily-zaobao.yml` 已去掉 `schedule`，仅 `workflow_dispatch`（`date` / `test_alert`），复用 `cloud-gen/check_daily.py`；避免与 Worker 告警重复发信。
5. **已弃用**：GitHub Actions `schedule`（本仓库实测 0 次触发）、Copilot CLI 生成（Free 额度有限，仅备选）、本机任务 `c906bb32`（保持 PAUSED，勿恢复）。

## 当前状态（截至 2026-12-27 13:50 北京）

- **2026-12-21 首次真实定时全链路成功（关机状态，不依赖本机）**：`cloud:15846495` 12:00 自动触发，12:16:42 提交第 030 期《明年的预期，第一次写成了带日期的清单》（commit `571fbe4`，10 条，`validate.py` 通过，`issueNo=030`）→ Cloudflare Workers Builds 自动部署（站点 `/posts/2026-12-21.json` 200）→ push 触发 `mail-on-push.yml` run `50726924382` success，12:19:59 投递唯一 verified `huzhou571@outlook.com`（queued，message_id `<Q22LKilC3wr7zrGwgL2Vai1DP7OrG3BwV6Ba@zaobao.sdgzu.edu.kg>`）→ 13:00 Worker 巡检当天已上线、`/api/monitor/check?dry=1` 返回 `silent`，无告警。
- 投递工作流「等待站点可读」步骤 180 秒内未探到 200，按设计回退 GitHub raw 取稿投递；原因是 Actions 出口 IP 访问站点遇 Bot Fight 挑战（既有已知项，不影响投递）。
- 第 029 期（2026-12-20《规则落地之后，责任才找得到人》）13:17 手工按 V4.6 上线，`validate.py` 通过；`posts/index.json` 29 条；邮件已投 verified `huzhou571@outlook.com`。
- 订阅者：1 人 `huzhou571@outlook.com`（verified）；unverified 一律视同未订阅。
- 规则现行 V4.6（61,253 字节，sha256 `e48e4210…`），三通道一致。
- 12-19 未出报原因已查实并纠偏：不是挂起 19 小时，是旧 prompt 要求「本地凭据 + 必须发信」，云端沙箱没有；轮次 12:03:22–12:18:22 卡在找凭据/发信上被中止。现 prompt 已自包含并加预检，见历史段 16:20。
- 自动链路已验证闭环：云端定时生成 → 原子提交 → 自动部署 → push 触发邮件 → 13:00 巡检静默，全程本机关机。缺稿告警分支（Worker Cron 发送告警）尚未在真实缺稿场景触发过，逻辑与发信绑定已演练/实测。
- 历史详情见文末各日期更新（按时间追加，旧段落已被本段取代）。

## 遗留隐患与判定（2026-12-21 14:30 复核）

1. **Worker 告警的「缺稿」分支尚未真实触发**：12-21 13:00 cron 在正常出稿日应静默（已确认当天 12:16 已上线、dry 检查 `silent`）；7 个分支已在 Node 模拟验证，线上 `test=1` 真实发信与限频已测；日后遇到真实缺稿才能验证 cron→告警全流程。
2. **资料库归档已完成（12-20 17:00）**：根目录仅留 V4.6 全文 `znB5pB7sW4i1Cv1IQjTBpz` 与索引 `Y9apHm0vmPQ8krUGceRVIO`；旧 V4.5/V4.3/V4.1 六份文档与 ARCHIVE 总览已移入文件夹《每日枣报 · 规则归档（历史版本）》（资料库无删除 API）。
3. **云端 prompt 内嵌经典 PAT**：scope `repo, workflow`，用户 `xiaoyulg`；2027-02 到期需换令牌并更新 prompt 的 `GH_TOKEN_B64`。
4. **第 028 期过不了 V4.6 validate（不回溯，不阻塞）**：不改已发布稿；重投 028 直接 `send_mail.py`。
5. **Copilot Free 仅备选**：Free 额度不够每日；不改回 Actions+Copilot。
6. **本机草稿勿当线上稿**：`/tmp/zaobao/work/2026-12-19.json` 为未发布草稿，与线上 028《安全，开始明码标价了》不同。

## 给各对话 / 客户端的约定

- 回答「自动任务是否正常 / 是否暂停 / 明天还出不出」前，先读本文件 + GitHub 最新提交/posts 索引；不要只看本机任务列表就下结论。
- 本机 `c906bb32` 保持 PAUSED，不要恢复；`cloud:15846495` 必须保持 ACTIVE。
- 规则以 `rules/manifest.json` 指向的现行文件为准（当前 V4.6）；改规则走 GitHub `rules/`。
- 本文件读取：`https://api.github.com/repos/xiaoyulg/daily-zaobao/contents/STATUS.md`（raw 常超时，优先 API）。

---

## 历史更新记录（按时间追加，仅供追溯）

## 12-27 13:50 更新（规则升至 V4.7，针对 033 期五类问题）
- commit `ac5453cc53c3` 新增 `rules/zaobao-prompt-V4.7.md`（67,214 B，sha `2fff9c92e5be…`，第 037 期/2026-12-28 起生效，036 及以前不回溯），同步升级 `cloud-gen/validate.py`。V4.6 保留不覆盖。
- 五项硬约束：①反 AI 对偶八股与假吐槽（整期对称对偶 ≤2 次、禁三段式与套路化中西温差对比、回归口语吐槽）；②国际重大冲突/灾害就事论事不强拐国内；③评论估算显式验算式与万/亿/千亿数量级核验（033 期 2.4 万亿÷3 亿人次=8000 元而非 800 元）；④企业 PR 通稿补审视角度；⑤quote 末尾标点全期统一、同一通讯社转引合并精简。质检扩至 35 项，新增第 34/35 项一票否决。
- `validate.py` 新增 `AI 对偶句超标`（>2 次）与 `高亮金句末尾标点不统一` 两项机械拦截；实测 033 期两项均被捕获，027 期通过。
- `rules-sync` 工作流成功（run 完成，manifest 与归档自动刷新至 V4.7，归档 11 快照，最新 `2026-12-27_1346_V4.7.md`）；站点 `/api/rules/version` 与 `/api/rules/current` 均为 V4.7、sha 一致。
- `cloud:15846495` 仅同步 prompt 内版本引用（V4.6→V4.7、33→35 项、新增第⑭条），调度（每日 12:00）、发信流程、凭据与幂等逻辑均未变；明日 12:00 读取 V4.7 全文与最新 validate.py 生效。

## 12-27 13:20 更新（单条新闻分享长图）
- commit `bcfdfdb6e477`：assets/app.js、assets/style.css 新增单条新闻「分享图」按钮（每条来源行右端）与原生 Canvas 2D 按需绘制 1080px 自适应竖图（报头+期数日期、编号标签、标题、正文、枣评卡片、高亮金句、来源+品牌落款+纯文字网址，无二维码）；toDataURL 转 img 全屏预览，支持遮罩/× 关闭与「下载图片」。零外部依赖，cloud:15846495、数据结构、首屏逻辑均未动。
- 线上实测（Chrome 无缓存）：首屏仍仅 2 个 posts/*.json 请求；第 1 条生成 1080×1704 PNG、第 10 条 1080×1648 PNG，提示语/下载名/关闭方式全通过，JS 错误 0。

## 12-27 13:10 更新（首页架构重构，期数无关 O(1) 首屏）
- commit `e3531add`：assets/app.js 移除首屏 `getAllIssues` 阻塞；首屏仅 2 个 posts/*.json 请求（index.json + 最新一期），正文拿到即渲染；阅读量/评论异步局部回填；往期 4 条标题直读 index.json；归档按 20 期分页、标签页按 20 条分页；posts/<date>.json 去掉 `cache: 'no-store'` 用默认缓存，index.json 保留 no-store。index.html 移除误固化的过期 Cloudflare 挑战脚本。
- posts/index.json 重构为极简元数据 `date/issue/title/tags`（每期前 5 频次标签），36 期 5288 B（原 5914 B）；`cloud-gen/GENERATE.md` 与 `cloud:15846495` prompt 第 4 步第 3 条同步改为写极简格式，调度/发信/排版未变。
- 实测（全新 Chrome 无缓存冷启动 5 轮，剔除 1 轮网络异常）：posts/*.json 请求恒为 2，正文出现 1332/1389/1482/1767 ms（中位 1482 ms）；归档页 20+16 条、0 个历史单期 JSON 请求。
- 已知限制：Cloudflare Workers Assets 默认返回 `Cache-Control: max-age=0, must-revalidate`，二次访问单期仍发条件请求（worker 改头在边缘 HIT 下未生效，已回滚）；绝对耗时受边缘 RTT + 两跳串行约 0.5 s 制约，但与期数无关。

## 12-22 21:15 更新（手机端云同步包落地，分享改图片模式）
- 从资料库 zip（nodeId `0lPQqskmW2oktvfqlJt8Z7`）导出 `cloud-sync/` 并经 GitHub API/直推落 main，commit `e65901cf`（`feat: 分享改图片模式 + 第2条双源修正 + 微信验证文件`）。16 个文件：assets/share.js、assets/style.css、assets/shares/2026-12-19/ 11 张 PNG、cloud-gen/generate_share_images.py、posts/2026-12-22.json（仅第2条）、微信验证 txt。两份待办 md 与所有 workflow 未动。
- 第2条来源改为新华社（中国政府网刊发通稿）+ 经济日报（记者常理），不再有央视集锦；`facts`/`sourceSpans` 同步配套调整，第1、3–10 条逐字未动。
- 线上验证全通过：03.png 200（PNG 1080x1440）、验证 txt 内容精确匹配、share.js 含 `assets/shares` 图片模式、第2条来源连续 3 次请求均为新来源。部署约 1 分钟后生效，期间有短暂滚动不一致。

## 12-21 14:30 更新（首次真实定时全链路成功，关机状态）
- 12:16:42 云端任务提交第 030 期《明年的预期，第一次写成了带日期的清单》（commit `571fbe4`，10 条，`validate.py` 通过）；站点 200；`mail-on-push` run `50726924382` success，12:19:59 给 huzhou571@outlook.com queued（message_id `<Q22LKilC3wr7zrGwgL2Vai1DP7OrG3BwV6Ba@zaobao.sdgzu.edu.kg>`）；`/api/monitor/check?dry=1` → published=true / silent。
- 说明：本机全程关机；Actions 探测站点 180s 未获 200（Bot Fight 挑战）后回退 GitHub raw 取稿，投递不受影响。

## 18:25 更新（云端推送自检通过 + 工作流加固 + 规则文档）

- **云端推送/部署链路已实测通过**：`workflow_dispatch push_probe=true`（run 50475569991）→ Actions 机器人 `zaobao-cloud-bot` 提交 `cloud-gen/push-probe.txt`（commit `becadfe0a8`）并 `git push origin HEAD:main` 成功 → Cloudflare Workers Builds 自动部署 → 站点 `https://zaobao.sdgzu.edu.kg/cloud-gen/push-probe.txt` 已读到本次 run 的内容。证明：GITHUB_TOKEN 能写 main，Actions 推送能触发站点部署；邮件链路已由 18:03 实投验证。**唯一未打通的仍是 Copilot CLI 生成通道（Access denied by policy settings）。**
- **工作流加固（commit `a71ab45093`）**：生成步骤不再 `|| true` 吞错——Copilot 非 0 退出即失败；`posts/<D>.json` 不存在、或与运行前 SHA 完全相同（未生成新稿）也失败；新增 `workflow_dispatch` 输入 `push_probe`；校验步改名「现行规则闸门」。目的：避免把「旧稿还在」误判为生成成功。
- **规则维护文档对齐**：`rules/README.md` 改为版本无关（按 `rules/manifest.json` 取现行文件，当前 V4.6），修掉过时的 V4.1 引用；根目录新增 `AGENTS.md`（任何 AI 对话/客户端先读 STATUS.md 与 manifest）。
- **跨端统一提示词（可直接粘贴到任意对话/客户端）**：`开始前先读 GitHub 仓库 xiaoyulg/daily-zaobao 的 STATUS.md，以及 rules/manifest.json 指向的现行规则全文（或 GET https://zaobao.sdgzu.edu.kg/api/rules/current）；状态与规则一律以 GitHub 为准。`
- **Copilot credits 说明**：GitHub Copilot CLI 按 token 用量扣 GitHub AI credits（1 credit = $0.01）；本仓库为个人仓库，用 `GITHUB_TOKEN` 跑 CLI 记在仓库所有者 xiaoyulg 的 Copilot 席位/计划上。具体剩余额度需登录 github.com/settings/copilot（或带 Plan read 权限的细粒度令牌调 `/users/xiaoyulg/settings/billing/ai_credit/usage`）查看。

## 12-20 13:25 更新（第 029 期手工补发上线）

- **12-20 12:00 主定时未产生任何运行**：Actions API 显示该工作流 `event=schedule` 累计 0 次，最近运行仍是 12-19 的 workflow_dispatch（50475569991 等）。工作流 state=active，仓库 Actions enabled（allowed_actions=all），仓库未归档、非 fork，pushed_at=2026-12-19T10:24:55Z，GitHub 平台状态正常。工作流文件 12-19 15:32（北京）才创建，12-20 12:00（UTC 04:00）是它的第一个主定时点，**未触发**。待 13:40（UTC 05:40）补发窗口验证 schedule 是否生效。
- **第 029 期已本地按 V4.6 手工生成并上线**：`2026-12-20`，subtitle「规则落地之后，责任才找得到人」，10 条（AI 合作组织理事会首次全会、尊界 V800 召回 25321 辆、四部门约谈哈尔滨、EPDM 反倾销续征 5 年、11 月用电量、CiADS 直线加速器贯通、美国新国会与对以军售、法国反生活成本抗议、公积金 560 条与二手房数据、6 岁男孩雪中报警救人收尾）。`validate.py` 通过；GitHub commit `fa70bfb1` 提交 `posts/2026-12-20.json` + `posts/index.json`（29 条，updatedAt 2026-12-20T13:17:11+08:00）；线上 `https://zaobao.sdgzu.edu.kg/posts/2026-12-20.json` HTTP 200，内容 SHA-256 与本地一致。
- **邮件**：`cloud-gen/send_mail.py 2026-12-20` 仅投 verified `huzhou571@outlook.com`（1 人），Cloudflare 已受理 queued，message_id `<opFeWbAR8dgPoWVyX8JysysyOeWJgagWtVK1@zaobao.sdgzu.edu.kg>`，日志 ok=true、delivered=[]、queued=[huzhou571@outlook.com]。因 029 已上线且校验通过，13:40 若触发定时，幂等预检会跳过，不会重复发信。
- **云端生成通道仍被阻断**：Copilot CLI 仍报 `Access denied by policy settings`；即使定时正常触发，生成步骤也会失败。每天自动出报仍须替换模型通道（给 Actions 配 API Key 驱动的生成脚本，或解决 Copilot CLI 权限）；本轮未改动。
- **遗留**：028 期 validate 两项 URL 跨条复用仍待修（未擅改已发布内容）；12-20 12:00 无 schedule run 的根因待 13:40 观察后补记。

## 12-20 13:58 更新（定时未触发的排查结论）

- **12:00 主触发与 13:40 补发窗口均未产生任何 schedule 运行**：`GET .../workflows/daily-zaobao.yml/runs?event=schedule` 累计 `total_count=0`；同时段全部运行都是用户手动 `workflow_dispatch`（13:33/13:38/13:41/13:54，actor=xiaoyulg）。
- **已排除的本地/配置原因**：workflow `state=active`；仓库 `private=false`、`fork=false`、`archived=false`；Actions `enabled=true`、`allowed_actions=all`；默认分支 main、工作流文件在 main；仓库 `pushed_at` 当日有提交；GitHub 平台状态 `All Systems Operational`。cron 写法与 UTC 时区（`0 4 * * *`=北京 12:00，`40 5 * * *`=北京 13:40）无误。
- **已做的两项排查动作**：
  1. 13:44 对工作流 `460146517` 执行 disable → enable（均 HTTP 204，state 回到 active），尝试强制 GitHub 重新注册 schedule；
  2. 13:45 在 main 新增临时探针 `.github/workflows/schedule-canary.yml`（commit `ccd2b78`，`cron: '*/5 * * * *'`，只打印 `event` 与 UTC 时间，不读写业务数据、不发信、不调外部服务）。截至 13:57，探针在 13:50、13:55 两个槽均 **0 次运行**（`total_count=0`）。
- **结论（截至 13:57）**：不是 cron、时区、分支、权限或仓库配置问题；**GitHub 侧的 `schedule` 事件没有投递到本仓库**。工作流自 12-19 15:32 创建以来 0 次 schedule；社区 2026-12 有“新建/改过 cron 的 schedule 数小时不触发、调度器积压”的同类报告。GitHub 官方也声明 schedule 为 best-effort、整点可能延迟或丢弃，但本次连 13:40 补发与 13:50/13:55 探针均未触发，已超出普通整点延迟。
- **云端生成通道另有一道独立故障**：用户 13:33 手动触发的 `dry_run=true` 运行 50586554219 走到了 Copilot：Copilot 退出码 0、但未写新稿，输出自述「本次运行被执行权限拒绝」；随后「posts/2026-12-20.json 与运行前完全一致」判定失败。即：**即使 schedule 恢复，生成步骤当前仍产不出稿件**。
- **建议的下一步（待用户确认）**：
  1. 用外部可靠定时替代 GitHub schedule：借现有 Cloudflare Worker 的 Cron Trigger 在北京时间 12:00/13:40 调 GitHub `workflow_dispatch` API（需在 Worker 配置一个可触发 Actions 的细粒度 GitHub 令牌），或改回一台常开机器定时；
  2. 把生成步骤从 Copilot CLI 改为可用的模型 API（自备 API Key 的脚本），或开通/修复 Copilot CLI 权限；
  3. 临时探针 `schedule-canary.yml` 在定性后删除；
  4. 在以上两项修好前，**每天出报仍需人工本地生成并上线**（今天 029 已按此路径完成，邮件已投递 queued）。

## 12-20 14:15 更新（架构调整：WorkBuddy 云端任务生成发布 + 推送触发投递邮件）

- **背景**：用户明确要求后台/云端自动生成并推送、不依赖本地电脑。GitHub Actions 的 schedule 事件 0 次到达（探针也不触发），Copilot CLI 又被策略拒绝（`Access denied`），两条原因叠加使 GitHub 侧无法自动出报。
- **生成改回 WorkBuddy 云端任务 `cloud:15846495`**（云端沙箱执行，电脑关机/离线也能跑）：状态已恢复 **ACTIVE**，rrule `FREQ=DAILY;BYHOUR=12;BYMINUTE=0`（每日 12:00 北京时间）。prompt 已重写为 V4.6 全流程：读 `/api/rules/current`（含回退）→ WebSearch/WebFetch 多源核实 → 10 条成稿 → 下载并运行 `cloud-gen/validate.py` 硬门 → GitHub Git Data API **单次原子提交** `posts/D.json` + `posts/index.json`（头部插入、title/subtitle 同为 subtitle、保留 90 天、updatedAt 实际时刻）→ 验证 raw 与站点 200。经典 PAT 以 base64 内嵌在任务 prompt 中，仅用于发布、不打印；沙箱不读任何本机文件。
- **订阅邮件改为推送触发**：新增 `.github/workflows/mail-on-push.yml`（push 到 main 且 `posts/*.json` 变化触发）：从 diff 找 **新增** 的 `posts/YYYY-MM-DD.json` → validate → 等站点新期次 200（最多 180 秒，超时降级用 raw 取稿）→ `cloud-gen/send_mail.py` 只投 verified 订阅者。同一期分两次提交也只触发一次。支持 `workflow_dispatch` 手动 `date` + `dry_run`。
- **已做验证**：① `dry_run` dispatch（run 50589678058）成功：检出→识别 2026-12-20→validate→跳过等待与发信；② 推送临时无效文件 `posts/2099-01-01.json`（run 50589751161）成功触发 push 工作流、正确识别期次并在 validate 失败、邮件步骤 skipped（未发信），随后删除该临时文件（commit 5882744b）。
- **下线**：删除 `.github/workflows/daily-zaobao.yml`（Copilot CLI 生成，策略拒绝）与临时探针 `schedule-canary.yml`。`cloud-gen/GENERATE.md` 保留作说明，不再由 Actions 调用；本地任务 `c906bb32…` 保持 PAUSED（群发已由 push 工作流承担）。
- **待观察**：2026-12-21 12:00 首次真实云端运行；若成功，推送后会自动触发邮件工作流。运行记录在 WorkBuddy「定时任务」→ 每日枣报。若当天未发布，仍可按人工路径补发（本轮 029 即人工生成）。
- **备注**：任务 `cloud:15846495` 之前 prompt 里的「已停用/不要恢复」说明已作废，以本条与现行 prompt 为准；2027-02 经典 PAT 到期时需生成新令牌并同步更新该任务 prompt 的 `GH_TOKEN_B64`。

## 12-20 14:25 更新（Copilot 通道已打通并实测；1–3 号项）

- **Copilot 阻塞根因 = 账号从未开通任何 Copilot 计划**：13:37 经 `/github-copilot/signup` 开通 **Copilot Free**（免费，无付款）；`settings/copilot/features` 显示 **Copilot CLI 策略 Enabled**，此前 `Access denied by policy settings` 即因无 Copilot 许可。
- **修了三处后 Copilot CLI 在 Actions 实测跑通**：① `cloud-gen/GENERATE.md` + 工作流加 `.dry-run` 抽检标记（否则 Copilot 读到既有 029 就按幂等不重写）；② `--allow-tool` 加 `url`（web_fetch 新闻检索被拒）；③ `--allow-tool` 用 **`shell`** 而非 `shell(*)`（官方语法 `shell(command:*?)`，`shell(*)` 不匹配任何命令 → Copilot 无法自跑 validate、留下一处 quote 非子串错误）。相关 commit：`daa6a49b88`、`69f6de11d7`、`44a669de4a`。
- **实测（dry_run）**：run `50588309672`（#10）05:55→06:22 UTC success：Copilot 退出码 0（约 27 分钟），生成 029 抽检稿 subtitle「发展要落地，服务须跟上」10 条、境外 4 家，`cloud-gen/validate.py` **校验通过**；提交/发信按 dry_run 跳过。前两次：`50586960800`（web_fetch 被拒未写稿）、`50587176440`（生成成功 11 分钟，validate 报 items[2] quote 非 comment 逐字子串）。
- **额度**：features 页 `Included credits 22% used`（含前面几次 dry_run）；Copilot Free 的 AI credits 额度 GitHub 未公布具体数值，按实测一次完整生成约占 15–22%/月，**免费额度不足以支撑每日出报**（要稳定每日建议 Copilot Pro $10/月 ≈1,500 credits/月，或换自备 API Key 脚本）。
- **与 14:10 架构调整的关系**：`daily-zaobao.yml` 已被删除（commit `827814584a`），上述 Actions 生成路径目前不在 main；本段只作事实记录——备选路径若恢复需配合「外部可靠定时（CF Worker cron→workflow_dispatch）」或付费额度。GitHub `schedule` 仍 0 次（含 canary 已删前未触发）；`cloud:15846495` 已 ACTIVE（另一会话 14:24 调整 rrule），邮件由 `mail-on-push.yml` 推送触发。

## 12-20 14:38 更新（云端任务出稿演练通过）

- 14:24 将 `cloud:15846495` 临时切为实验模式（只生成+校验，报告写入仓库 issue；不推送、不发信、不改仓库文件），14:34:58 完成，云端总用时约 11 分钟。
- 演练产出 2026-12-20 第 029 期 10 条稿（subtitle「正主不在，替班的先顶一阵」）；云端 validate.py 通过（2 轮，首轮修 3 处 quote 子串），本地复验通过；跨近 30 期 comment 8-gram 0 重复、套路词 0 命中；未产生新提交、未部署、未发信。报告见 issue #1（已复核评论并关闭）。
- 随后已恢复正式 prompt（V4.6 全流程生成+GitHub 原子提交）与 rrule 每日 12:00，状态 ACTIVE，nextRunAt 2026-12-21 12:00。
- 观察点：演练稿第 10 条（糖葫芦）只有 1 个来源；正式运行可留意此类轻条目是否补到多源。


## 12-20 15:40 决策记录（不重构：保留 V4.6 + WorkBuddy 云端任务，零 Copilot）

- 讨论过 Gemini 建议的「RSS 规则生成 + 静态 index.html + GitHub Pages + generate_news.py」重构；**结论：不采用**。该方案会放弃 V4.6 编辑体系（10 条精选、枣评、多源核实、33 项 validate），且站点是 Cloudflare Worker 不是 GitHub Pages。
- 主编确认：保留 V4.6 全套；站点仍为 `https://zaobao.sdgzu.edu.kg`；生成可继续用 WorkBuddy 云端任务 `cloud:15846495`；不需要自备其他模型 API；日常不调用任何 Copilot。
- 现状核验（15:38）：`cloud:15846495` = **ACTIVE**，`FREQ=DAILY;BYHOUR=12;BYMINUTE=0`，prompt 为 V4.6 全流程（幂等检查→读 `/api/rules/current`→WebSearch/WebFetch→写稿→validate.py→Git Data API 原子提交 `posts/D.json`+`posts/index.json`→验证线上 200；发信由 push 触发 `mail-on-push.yml`，任务本身不发信）。
- 即：**不依赖电脑、不耗 Copilot、自动生成并发布网站** 的链路已在位；唯一未验证点是 **2026-12-21 12:00 首次真实定时运行**（今日 029 为 13:17 人工补发）。


## 12-20 16:00 新增防静默断更巡检（Dead Man's Switch）

- 新增 `.github/workflows/check-daily-zaobao.yml` + `cloud-gen/check_daily.py`：每日北京时间 12:30（UTC `30 4 * * *`）检查 `posts/<当天>.json` 是否存在、合法、date 匹配、10 条齐全；已出稿则静默退出；缺稿则复用 `zaobao-mail/deliver.py` + `CLOUDFLARE_API_TOKEN` 向 `huzhou571@outlook.com` 发告警邮件《【告警】今日新枣晨报 12:30 仍未出稿》（按主编指定标题）。支持 `workflow_dispatch`，输入 `test_alert=true` 发测试告警邮件。
- 已本地验证 4 个分支：今日已出稿静默、缺稿告警（dry-run）、测试告警（dry-run）、默认取北京日期；YAML 通过解析。
- **风险未消除**：本仓库 GitHub Actions `schedule` 此前 12-20 12:00/13:40 与 `*/5` 探针均 0 次触发（写法 `0 4 * * *` / `40 5 * * *` 的 UTC 换算无误）；若平台仍不投递 `schedule`，该巡检自身也不会运行，需改为外部触发 `workflow_dispatch`（如 CF Worker cron）才算真正闭环。


## 12-20 16:20 补记：12-19 12:03 生成失败的真实原因（复盘更正）

- **不是「云端任务挂起 19 小时」。** 云端会话 `2134137477688221696` 的生成轮次 12:03:22 开始、12:18:22 最后一次工具返回后中止（正好 15 分钟，无最终答复、无错误文案，推测触及云端单轮时限）。该会话 21:39「同步规则更新」与次日 07:00「隐患清单」是复用同一会话的后续问答，不是生成卡住。
- **当时 prompt 是旧版**：要求「令牌从本地已配置的 base64 凭据解码」发布 +「第五步邮件推送（必须完成）」。云端沙箱没有该本地凭据，也没有发信工具。
- **轮次内实际进度**：12:09–12:12 已生成完整 028 草稿 `/tmp/zaobao/work/2026-12-19.json`（subtitle《工厂和居民，被写进了备战清单》），但未发布；改用 github-connector `get_token.sh` 取得的集成 token 写 `contents` 返回 `403 Resource not accessible by integration`、`git push` exit 128；之后一直在找凭据与发信通道，15 分钟到点被中止。15:23 人工补发的才是线上 028《安全，开始明码标价了》。
- **已根治**：现行 `cloud:15846495` prompt 已自包含——内嵌 base64 PAT，走 GitHub REST/Git Data API 原子提交，**任务本身不发信**（由 push 触发 `mail-on-push.yml`），不再引用本地路径或本地凭据。
- **待办**：① 12:30 巡检需外部 cron 触发（CF Worker Cron 或 Oracle crontab）；② 可在 prompt 开头加「内嵌令牌写权限预检，403 立即失败并明说」，避免同类问题再耗时间。


## 12-20 16:55 纠正措施：12-19 复盘落地（prompt 预检 + Worker 13:00 独立告警）

- **云端任务 prompt 已加固**（`cloud:15846495`，仍 ACTIVE，每日 12:00）：幂等检查后新增「发布令牌预检」——解内嵌 base64 PAT 后 `GET /user` + `GET repos/xiaoyulg/daily-zaobao/git/ref/heads/main`，要求 200 且 `X-OAuth-Scopes` 含 `repo`；不满足立即终止并明说原因，禁止再花步骤找凭据。另明示：内嵌 PAT 是唯一发布凭据，禁用 github-connector `get_token.sh`、本地路径/本地凭据、其他环境变量令牌；不尝试发信、不找 sendmail/msmtp/发信 skill（发信只走 push 触发的 `mail-on-push.yml`）。已实测该 PAT：`/user` 200（xiaoyulg）、scopes `repo, workflow`、仓库权限 admin/push、main `b17ae2f6`。
- **防静默断更告警改为 Cloudflare Worker 独立执行**（不依赖 GitHub Actions schedule）：`wrangler.jsonc` 新增 cron `0 5 * * *`（北京 13:00）与 `send_email` 绑定 `SEND_EMAIL`（`destination_address` 固定 `huzhou571@outlook.com`，无需任何密钥）；`worker.js` 的 `scheduled()` 按 `event.cron` 分流（`0 5 * * *` 巡检、`45 4 * * *` 原 IndexNow），巡检检查站点/GitHub 当日 `posts/<D>.json`（`date==D` 且 10 条），缺稿发《【告警】今日《每日枣报》13:00 仍未出稿》，KV `deadman:alert:<D>` 去重 3 天；新增手动验证入口 `GET /api/monitor/check?key=<SUB_KEY>[&date=][&dry=1][&test=1]`（test 限 1 次/小时）。
- **时间从 12:30 改为 13:00**：历史出稿 12:07–12:53（12-14 12:30、12-16 12:52、12-17 12:45），12:30 会误报；13:00 仍早于人工兜底时间，留出约 1 小时处置。
- **Actions 巡检工作流去掉 schedule**：`check-daily-zaobao.yml` 仅保留 `workflow_dispatch`（新增 `date` 输入），作为手动/备份；`check_daily.py` 标题同步为 13:00 /《每日枣报》。避免 GitHub schedule 若恢复时与 Worker 告警重复发信。
- **验证**：Worker 逻辑已在 Node 模拟环境跑通 7 个分支（未授权 401 / 已上线静默 / 缺稿告警 / KV 去重 / 测试告警+限频 / Cron 调度分流 / 发送失败不写去重）；部署后已在线上调用 `dry=1` 与 `test=1` 实测（结果见当次执行记录）。

- **线上实测（16:26–16:32）**：部署生效（push 后约 20–30 秒）；`GET /api/monitor/check?key=<SUB_KEY>&dry=1` → `{"source":"assets","published":true,"action":"silent"}`；`&date=2026-12-21&dry=1` → `would-send-alert`（assets/jsdelivr/raw 均 404）；`&test=1` → `test-sent`，messageId `<nLqUV8WIblKfCxhetIiJq8hsTt1E4uPtk0lx@zaobao.sdgzu.edu.kg>`（经 send_email 绑定真实发出），紧接重复调用 → `rate-limited`。
- 排障发现：Worker 回源自身域名得 HTTP 522、GitHub API 匿名限流 403，故巡检第一优先改为 `env.ASSETS.fetch()` 读同一部署的静态资源（`source:"assets"`），jsDelivr / raw.githubusercontent 兜底。
- 相关提交：`16c3158523`（Worker+配置+工作流+文档）、`db35838571`（诊断）、`e583ac0974`（ASSETS 优先）。`cloud:15846495` prompt 已更新（仍 ACTIVE，每日 12:00；connector 仍绑定 github，但 prompt 明令禁止使用连接器令牌发布）。

## 12-27 14:50 外部诊断修复（校验器 + 元数据 + 规则瘦身）
- `cloud-gen/validate.py`：修复 `foreign_check` 假校验（国际标签条目逐条初始化 `has_foreign` 并核对境外原文媒体正则，缺失即拦截；正则对齐规则 §2.1 C 级/§2.2）；抽取 `check_item()` 供正文 `items` 与 `education.items` 共用（枣评 ≤260、禁用词/套路短语、quote 逐字子串、sourceSpans 唯一与全引用、URL 跨条含教育观察复用均拦截）；`DUAL_PATTERNS` 补「与其说…不如说」「表面上…实际上」「看似…实则」；转载堆砌仅打印 `[WARN]` 不阻断。定向测试 6 组全通过；最新一期 `posts/2026-12-27.json` 校验通过。
- `rules/zaobao-prompt-V4.7.md` 瘦身：67,214 B → 59,781 B（sha `4fbdff32c4f2…`），版本演变历史/补丁说明/事故背景与废止分层残留剥离到 `rules/ARCHIVE.md`，35 项质检与全部硬规则原样保留；`rules/manifest.json` 修正 title、effectiveFrom=2026-12-28、bytes、sha256、updatedAt 与 changelog；`rules/README.md`、`rules/ARCHIVE.md`、`AGENTS.md` 版本引用同步至 V4.7。
- `cloud:15846495` 版本自检加正式版本号正则 `^zaobao-prompt-V\d+\.\d+\.md$`（排除草稿/测试文件），调度（每日 12:00）、发信流程、凭据与幂等未变。前端 `assets/app.js` 未改动，`getAllIssues` 仅在 `#/tags`、`#/tag/…` 触发，首页初始化与 `#/archive` 均不调用。

## 12-27 15:10 首页静态预渲染（消除四跳白屏）
- `index.html`：`<main id="app">` 内加唯一 `<!-- PRERENDER_START -->` / `<!-- PRERENDER_END -->` 锚点，并预渲染第 036 期（2026-12-27）完整正文，带 `data-prerender-date="2026-12-27"`；`app.js?v=20261227b`。体积 2,261 B → 86,882 B（84.85 KB）。
- `cloud-gen/prerender.py`（新增，纯标准库）：从 `posts/<D>.json` + `posts/index.json` 复刻 `assets/app.js` 的 `renderIssue()` 生成同构 HTML，精准替换锚点之间内容；与 Node 执行线上 `renderIssue()` 的输出逐字节比对一致（84,595 B）；无锚点/异常仅打印 `[WARN]` 并返回非 0，可重复执行幂等。
- `assets/app.js`：默认入口检测 `article.issue[data-prerender-date]`，与 `index.json` 最新期一致则原地保留静态 DOM、异步回填 `getViews`/`getComments` 与往期阅读量（不再先清空重绘）；若索引有更新期次则走常规渲染无缝替换；分享图点击在预渲染模式下按需 `loadJSON` 当期数据后绘制。「往期归档」「标签网」「单期历史」逻辑不变。
- `cloud:15846495` 第四步新增预渲染与容错，单次原子提交按需包含 3 个 blob（`posts/D.json`、`posts/index.json`、`index.html`）；调度每日 12:00、发信流程、凭据与幂等均未变。

## 12-27 15:38 总编审稿修复（优先级 2、3；优先级 1 暂不动）
- `cloud:15846495` 第一步：版本自检提到回退之前，得出最高正式版本号 `LATEST_FILE`，回退 b 由写死 `zaobao-prompt-V4.7.md` 改为 `rules/<LATEST_FILE>`（自检失败才退化为 manifest 的 file 字段）；调度每日 12:00、发信流程、凭据与幂等未变。
- `rules/zaobao-prompt-V4.7.md`（60,329 B，sha `d214b61eb6e6…`）：§4.5 请回第 014 期枣评反例（去日期标注，保留「框架句」与「给十条各留座位」解析）；§2.2 第 2 条明确涉海外条目必须打「国际」标签。35 项质检与全部硬规则零改动。`rules/manifest.json` 同步 bytes/sha256/updatedAt/changelog。
- `cloud-gen/validate.py`：对齐 §2.2 第 2 条，新增标题海外主体信号漏打「国际」标签的 `[WARN]` 提醒（不阻断，避免「国内主体+海外去向」误杀）；清除报错文案中的 V4.4/V4.5 过期版本字样。第 036 期回归通过（0 err / 0 warn），定向测试通过。
