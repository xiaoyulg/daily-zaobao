# 《每日枣报》— 给所有 AI 对话 / 客户端 / 协作者

处理本项目任何事项前，先读这两处，勿凭记忆或本地副本判断：

1. **运行状态与进展**：`STATUS.md`（建议用 `https://api.github.com/repos/xiaoyulg/daily-zaobao/contents/STATUS.md` 读；raw 在本机常超时）。
   - 生成+发布：WorkBuddy **云端定时任务** `cloud:15846495`（每日 12:00 北京时间，云端沙箱执行，不依赖本机开机），按 V4.6 生成并提交 `posts/D.json` + `posts/index.json`。
   - 订阅邮件：GitHub Actions 工作流 `.github/workflows/mail-on-push.yml` 在 push 新增期次后自动校验并只投 verified 订阅者（`workflow_dispatch` 可 date+dry_run 补投/检查）。
   - 本地 WorkBuddy 任务 `c906bb32-3952-43f4-87b1-f89a74ecf915` 保持 **PAUSED**，勿恢复；`cloud:15846495` 为云端任务，**必须保持 ACTIVE**。
   - GitHub Actions 的 `schedule` 事件经实测 0 次到达（2026-12-20），原 Copilot CLI 生成通道被策略拒绝，二者均已弃用。
   - 防静默断更巡检：Cloudflare Worker Cron `0 5 * * *`（北京 13:00，`worker.js` + `wrangler.jsonc`）检查当天稿件是否上线，缺稿经 `send_email` 绑定向 `huzhou571@outlook.com` 发告警（KV 去重）；不依赖 GitHub Actions schedule。手动验证 `GET https://zaobao.sdgzu.edu.kg/api/monitor/check?key=<SUB_KEY>&dry=1`（`test=1` 发测试告警，1 次/小时）；Actions `check-daily-zaobao.yml` 仅保留手动/备份。
2. **现行生成规则**：读 `rules/manifest.json` 的 `version` / `file`，再完整读 `rules/<file>`（或 `GET https://zaobao.sdgzu.edu.kg/api/rules/current`）。当前 V4.6（2026-12-19 第 029 期起生效）。改规则只按 `rules/README.md` 写入 GitHub `rules/`；本地副本只读；只在对话里说"改了规则"不算数。

## 红线 / 约定

- 非定时生成的内容（模拟稿、草稿、改稿）一律不推送：不发邮件、不发布、不触发云端自动化。
- 不覆盖已发布期次（`posts/YYYY-MM-DD.json` 已存在且通过 `cloud-gen/validate.py` 即幂等跳过）；补发/重发走 Actions `workflow_dispatch`。
- 邮件只投 verified 订阅者；unverified 视同未订阅（不补发验证信、不重试、不单独处理 `limogang@outlook.com`）。
- 密钥不入库：GitHub Secrets `ZAOBAO_SUB_KEY`、`CLOUDFLARE_API_TOKEN`；本机 `~/.config/zaobao/mail.env`、`~/.config/zaobao/gh_token`（600 权限）。
- 测试入口：`workflow_dispatch` 的 `dry_run`（只生成+校验，不提交不发信）、`push_probe`（只验证 Actions 推 main + 站点部署）。
- 告警链路与出稿链路解耦：巡检只看线上 `posts/<D>.json`，不调用云端生成任务，也不经本机。

## 每次自动运行做什么

1. **云端任务（12:00）**：幂等检查（当日已发布则跳过）→ 读现行规则 → 多源取材生成 10 条 → `validate.py` 必须通过 → GitHub Git Data API 单次原子提交 `posts/D.json` 与 `posts/index.json` → 验证线上可读。
2. **推送触发的邮件工作流**：push 新增 `posts/YYYY-MM-DD.json` → `validate.py` → 等站点可读 → `cloud-gen/send_mail.py` 只投 verified 订阅者（同日只发一次，手动 dispatch 注意勿重复）。
