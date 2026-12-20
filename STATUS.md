# 每日枣报 · 运行状态（跨端单一事实源）

> 最近更新：2026-12-20 15:15（北京时间）
> 约定：任何对话、任何客户端要改「进展/状态」，请更新本文件并提交到 main；不要只写在本机记忆或某一个对话里。

## 一句话结论（当前有效）

**每日出报已改为「WorkBuddy 云端任务生成+发布 → GitHub push 触发邮件投递」；本机 `cloud:15846495` 已恢复 ACTIVE（云端沙箱执行，不依赖本机开关机），本机 `c906bb32` 保持 PAUSED（勿恢复）。**

## 当前链路（2026-12-20 14:15 起，当前唯一自动路径）

1. **生成+发布**：WorkBuddy 云端定时任务 `cloud:15846495`（ACTIVE，每日 12:00 北京，云端沙箱执行）读 `/api/rules/current`（现行 V4.6）→ 检索核实写 10 条 → 运行 `cloud-gen/validate.py` 硬门 → 用 GitHub Git Data API **单次原子提交** `posts/<D>.json` + `posts/index.json` → 验证 raw 与站点 200；Cloudflare Workers Builds 随 push 自动部署。
2. **邮件**：`.github/workflows/mail-on-push.yml`，push main 且 `posts/*.json` 变化触发：识别 diff 中**新增**的 `posts/YYYY-MM-DD.json` → `validate.py` → 等站点新期次 200（最多 180s）→ `cloud-gen/send_mail.py` 只投 verified 订阅者。支持 `workflow_dispatch`（`date` / `dry_run`）手动补投。
3. **已下线**：GitHub Actions `daily-zaobao.yml`（Copilot CLI 生成）与 `schedule-canary.yml` 已删除。原因：GitHub `schedule` 事件在本仓库 0 次到达（平台侧，探针也 0 次）；Copilot CLI 虽已于 12-20 13:37 开通 Free 并 dry_run 跑通（run 50588309672），但额度有限（Included credits 22% used，一次生成约 15–22%/月），仅作备选。
4. **本机**：`~/.config/zaobao/mail.env` 已配 `ZAOBAO_SUB_KEY` + `CLOUDFLARE_API_TOKEN`（600，不入库），本机 `zaobao-mail/deliver.py` 可手动补投；**本机任务 `c906bb32` 保持 PAUSED，不要恢复**（群发由 push 工作流承担，避免重复发信）。`cloud:15846495` 的旧「已停用勿恢复」说明作废，以本条为准。

## 当前状态（截至 2026-12-20 15:10 北京）

- 今日第 029 期（2026-12-20《规则落地之后，责任才找得到人》）已 13:17 手工按 V4.6 上线，`validate.py` 通过；`posts/index.json` 29 条。
- 今日邮件已投递：`send_mail.py 2026-12-20` → verified `huzhou571@outlook.com` queued（message_id `<opFeWbAR8dgPoWVyX8JysysyOeWJgagWtVK1@zaobao.sdgzu.edu.kg>`）。
- 订阅者：1 人 `huzhou571@outlook.com`（verified）。unverified 一律视同未订阅，不补发验证信、不推送、不重试。
- 规则现行 V4.6（61,253 字节，sha256 `e48e4210…`），三通道一致（manifest / 站点 / API）。
- **下一次真实验证点：2026-12-21 12:00** 云端任务 `cloud:15846495` 正式运行；成功后 push 应自动触发 `mail-on-push.yml` 发信。
- 历史详情见文末各日期更新（按时间追加，旧段落中「Actions 生成」「cloud:15846495 已停用」等表述已被 14:15 及之后更新取代）。

## 遗留隐患与判定（2026-12-20 15:10 复核）

1. **无失败告警（P1）**：云端任务若 12:00 失败或 push 后邮件步骤失败，无主动通知，只能事后看 WorkBuddy 定时任务记录 / Actions。待决定是否加告警。
2. **第 028 期过不了新版 validate（P2，不阻塞）**：`validate.py posts/2026-12-19.json` 报 2 项 URL 跨条复用（items[5]↔items[3] 共用 163 华尔街见闻聚合页；items[7]↔items[4] 共用 cctv 壳链接），另有 items[3]↔education[0] 共用腾讯早报聚合页（脚本只列前 2 项）。V4.6 声明 028 及以前不回溯；029 起校验通过。结论：**不改已发布稿**；如需重投 028 直接 `send_mail.py`，无需重过 validate。
3. **规则归档已补齐（本次）**：V4.4 原样补入 `rules/archive/2026-12-18_1910_V4.4.md`（53,840 字节，sha `7b4e7222…`，commit 7004833e），`archive/index.json` 10 条；`rules/ARCHIVE.md` 重写为版本无关（原仍写「现行 V4.1」）。
4. **资料库旧文档待清（P2）**：旧 V4.5 全文（nodeId `xjtshkWL1JUZqzPGBAolpT`）与旧索引（`0nZh3a1taijDs6yMUlk64H`）仍在，可能误导旧客户端；新 V4.6 全文 `znB5pB7sW4i1Cv1IQjTBpz`、索引 `Y9apHm0vmPQ8krUGceRVIO`。
5. **Copilot credits 可持续性**：Free 额度不足以支撑每日；若改用 Actions+Copilot 生成，需 Pro（$10/月）或改自备 API Key 脚本。
6. **云端任务 prompt 内嵌经典 PAT**：2027-02 到期时需换新令牌并更新 prompt 中 `GH_TOKEN_B64`。
7. **本机草稿勿当线上稿**：`/tmp/zaobao/work/2026-12-19.json` 为未发布的自拟 028 草稿，与线上 028《安全，开始明码标价了》不同。

## 给各对话 / 客户端的约定

- 回答「自动任务是否正常 / 是否暂停 / 明天还出不出」之前，先读本文件 + GitHub 最新提交/posts 索引；不要只看本机任务列表就下结论。
- 本机 `c906bb32` 保持 PAUSED，不要恢复；`cloud:15846495` 为 ACTIVE（云端任务，日常无需本机操作）。
- 规则以 `rules/manifest.json` 指向的现行文件为准（当前 V4.6）；改规则走 GitHub `rules/`（见 `rules/README.md`），不要改本机缓存副本。
- 本文件可在浏览器或 GitHub API 读取：`https://api.github.com/repos/xiaoyulg/daily-zaobao/contents/STATUS.md`（raw 地址在本机常超时，优先用 API）。

---

## 历史更新记录（按时间追加，仅供追溯）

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
