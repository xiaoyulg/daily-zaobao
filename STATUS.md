# 每日枣报 · 运行状态（跨端单一事实源）

> 最近更新：2026-12-19 18:25（北京时间）
> 约定：任何对话、任何客户端要改「进展/状态」，请更新本文件并提交到 main；不要只写在本机记忆或某一个对话里。

## 一句话结论

网站生成、发布、邮件投递已**全部迁到 GitHub Actions 云端**，本机开关机不影响出报。**本机两个 WorkBuddy 定时任务已停用（PAUSED），属预期，不要恢复。**

## 云端链路（唯一自动路径）

- 工作流：`.github/workflows/daily-zaobao.yml`
  - 主触发：每日 **12:00**（北京，UTC 04:00，`0 4 * * *`）
  - 补发窗口：每日 **13:40**（北京，UTC 05:40，`40 5 * * *`）
  - 手动触发：`workflow_dispatch`（`dry_run=true` 只生成校验，不提交发布）
  - 步骤：幂等预检（当日 `posts/<D>.json` 存在且通过 `cloud-gen/validate.py` → 全部跳过，防重复生成/推送/发信）→ 安装 Copilot CLI → 生成 → 校验 → commit/push main（触发 Cloudflare Workers Builds 部署站点）→ 探测线上 → `cloud-gen/send_mail.py` 投递 verified 订阅者。
- 鉴权（GitHub Secrets）：`ZAOBAO_SUB_KEY`、`CLOUDFLARE_API_TOKEN`（权限：Email Sending:Edit + Email Routing Addresses:Read）。
- 规则：`rules/manifest.json` 指向现行规则文件（当前 V4.6，2026-12-19 第 029 期起生效）；`cloud-gen/GENERATE.md` 按 manifest 读，不写死版本。
- 邮件：Cloudflare Email Service，发件人 `每日枣报 <daily@zaobao.sdgzu.edu.kg>`；**只投 verified 收件人**；unverified 视同未订阅（不发验证信、不重试、不单独处理 `limogang@outlook.com`）。

## 本机状态（停用，勿恢复）

- WorkBuddy 定时任务 `cloud:15846495`（每日枣报·生成发布）与 `c906bb32-3952-43f4-87b1-f89a74ecf915`（每日枣报·订阅投递）：**均 PAUSED**，prompt 已改为停用说明。若恢复会与云端双跑（12:00 覆盖/重复提交、12:40 重复发信），因此保持暂停。
- 本机 `~/.config/zaobao/mail.env`：已配置 `ZAOBAO_SUB_KEY` + `CLOUDFLARE_API_TOKEN`（令牌名 `zaobao-mail-local`，600 权限，不入库）。本机 `zaobao-mail/deliver.py` 可直接运行 `--check` / `--date <D>`（实测正常）。
- 本机 wrangler OAuth 凭据已于 2026-12-11 失效，不再使用；脚本优先用 API Token。

## 当前状态（截至 2026-12-19 18:05 北京）

- 第 028 期（2026-12-19，「安全，开始明码标价了」）已发布上线。
- 首次云端定时 cron 真实触发：**12-20 12:00（北京）待观察**；12-19 曾用 workflow_dispatch 做幂等触发验证（全绿，跳过步骤）。
- **⚠️ 12-19 18:20 workflow_dispatch（dry_run=true）实测结果：失败，bloquent 在云端生成通道。** 运行 50475487422：安装 Copilot CLI ✅ → 生成步骤报 `Error: Access denied by policy settings`（Copilot CLI 无权限，`GET /copilot/billing` 返回 404，疑似账号无 Copilot 订阅/未开 CLI 政策）→ 校验步骤因未产出新 JSON 失败。此前几次"成功"运行都只是幂等跳过（步骤 4–9 skipped），**云端 Copilot CLI 生成从未真正成功过**。结论：若不在 12-20 12:00 前解决模型通道，明天两次定时都会在生成步骤失败、不出报、不发信。
- **⚠️ 现有 028 期 JSON 过不了 validate.py（2 项 URL 跨条复用，V4.6 规则）：** items[3]（证监会）与 items[5]（美联储）共用 163.com 华尔街见闻链接；items[4]（中央农村工作会议）与 items[7]（智神星一号）共用 yssw.cctv.cn 央视网链接。属与第 9 条同类的来源错配，待核实修正（未擅改已发布期）。也正因此，今天任何非 dry_run 触发的预检也会判定 028 不通过而不跳过。
- 订阅者：1 人 `huzhou571@outlook.com`（verified，12-19 17:49 重新订阅）；第 028 期已于 12-19 18:03 投递（queued）。
- 已知未闭环/限制：
  1. 12-20 12:00 首次真实 cron 未实测；**且 12-19 18:20 实测云端 Copilot CLI 生成被政策拒绝（Access denied by policy settings），在此之前明天定时必然失败，需先解决模型通道（开通 Copilot CLI 权限或改用 API Key 驱动的生成脚本）**；
  2. Copilot CLI credits 可持续性未知（免费额度有限）；
  3. 12:00 与 13:40 双失败时无告警、无二次兜底；
  4. unverified 收件人不会自动重发验证信（需本人点验证链接或 CF 面板手动重发）。

## 如何查看最新运行结果

- Actions 运行记录：https://github.com/xiaoyulg/daily-zaobao/actions/workflows/daily-zaobao.yml
- 最新期次：`posts/index.json` 首条；站点 https://zaobao.sdgzu.edu.kg
- 云端投递结果：看对应 Actions 运行的「邮件投递」步骤日志；本机 `zaobao-mail/logs/deliver-<D>.json` 仅在本机脚本执行时生成。

## 给各对话 / 客户端的约定

- 回答「自动任务是否正常 / 是否暂停 / 是否受本机影响 / 明天还出不出」之前，先读本文件 + Actions 最近一次运行；不要只看本机任务列表是 PAUSED 就判断"明天不会出报"。
- 本机任务保持 PAUSED，不要恢复；需要立即补发当天，用 GitHub Actions `workflow_dispatch`。
- 规则修改走 GitHub `rules/`（见 `rules/README.md`），不要改本机缓存副本。
- 本文件可在浏览器或 GitHub API 读取：`https://api.github.com/repos/xiaoyulg/daily-zaobao/contents/STATUS.md`（raw 地址在本机常超时，优先用 API）。
