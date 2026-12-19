# 《每日枣报》— 给所有 AI 对话 / 客户端 / 协作者

处理本项目任何事项前，先读这两处，勿凭记忆或本地副本判断：

1. **运行状态与进展**：`STATUS.md`（建议用 `https://api.github.com/repos/xiaoyulg/daily-zaobao/contents/STATUS.md` 读；raw 在本机常超时）。
   - 生成+发布+邮件已全部迁至 GitHub Actions 云端（`.github/workflows/daily-zaobao.yml`，北京时间每日 12:00 主触发、13:40 补发，幂等预检）。
   - 本机 WorkBuddy 两个定时任务（`cloud:15846495`、`c906bb32-3952-43f4-87b1-f89a74ecf915`）已 **PAUSED**，属预期，**不要恢复**。
2. **现行生成规则**：读 `rules/manifest.json` 的 `version` / `file`，再完整读 `rules/<file>`（或 `GET https://zaobao.sdgzu.edu.kg/api/rules/current`）。当前 V4.6（2026-12-19 第 029 期起生效）。改规则只按 `rules/README.md` 写入 GitHub `rules/`；本地副本只读；只在对话里说"改了规则"不算数。

## 红线 / 约定

- 非定时生成的内容（模拟稿、草稿、改稿）一律不推送：不发邮件、不发布、不触发云端自动化。
- 不覆盖已发布期次（`posts/YYYY-MM-DD.json` 已存在且通过 `cloud-gen/validate.py` 即幂等跳过）；补发/重发走 Actions `workflow_dispatch`。
- 邮件只投 verified 订阅者；unverified 视同未订阅（不补发验证信、不重试、不单独处理 `limogang@outlook.com`）。
- 密钥不入库：GitHub Secrets `ZAOBAO_SUB_KEY`、`CLOUDFLARE_API_TOKEN`；本机 `~/.config/zaobao/mail.env`、`~/.config/zaobao/gh_token`（600 权限）。
- 测试入口：`workflow_dispatch` 的 `dry_run`（只生成+校验，不提交不发信）、`push_probe`（只验证 Actions 推 main + 站点部署）。

## 每次自动运行做什么

1. 幂等预检：当日 `posts/<D>.json` 存在且过 `cloud-gen/validate.py` → 跳过全部步骤。
2. 安装 `@github/copilot` → 按 `cloud-gen/GENERATE.md` 生成（读 manifest 现行规则）→ 校验 → commit/push main → 探测线上 → `cloud-gen/send_mail.py` 投递 verified 订阅者。
