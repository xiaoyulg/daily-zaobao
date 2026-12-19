# 每日枣报 · 生成规则维护协议

这份文件是**所有客户端修改生成规则的唯一操作说明**。手机、桌面、云端定时任务、任何 AI 对话，要改规则都按这里做，规则就能保持一致。

## 一句话原则

> **规则只有一份，在 GitHub：由 `rules/manifest.json` 的 `file` 字段指向的现行规则文件（当前为 `rules/zaobao-prompt-V4.6.md`）。改它 = 改规则。除此之外没有第二份"有效规则"。**

- 对话里说"把规则改成 X"**不算改规则**——除非 GitHub 上的规则文件真的被改了。
- 本地 `zaobao-rules/` 下的文件只是缓存副本，**只读**，在那里改不算数。
- 动手前先读 `rules/manifest.json` 确认 `version` 与 `file`，不要凭记忆写死版本号（当前 V4.6，2026-12-19 第 029 期起生效）。

## 怎么改（任选其一，结果相同）

修改前先读 `rules/manifest.json`，下面用 `<file>` 代表当前生效的规则文件名（示例：`zaobao-prompt-V4.6.md`）。

### 方式 A：GitHub 网页 / App（手机最方便）

1. 打开 `https://github.com/xiaoyulg/daily-zaobao/edit/main/rules/<file>`
2. 修改，拉到页面底部，选 **Commit directly to the main branch**
3. 提交即生效。
4. 若要升大版本：把文件另存为新版本名（如 `zaobao-prompt-V4.7.md`，并同步改首行版本号）再提交，不要覆盖旧版本。

### 方式 B：用脚本（桌面 / AI 对话）

把新规则全文存成文件（首行含 `# 《每日枣报》生产提示词` 与版本号），然后：

```
python3 rules/push_rule_update.py <新规则全文路径> --note "本次改了什么"
```

脚本从环境变量 `ZAOBAO_GH_TOKEN` 或本机 `~/.config/zaobao/gh_token` 读令牌，校验首行与最小字节数，并按首行版本号写入 `rules/zaobao-prompt-<版本>.md`。

### 方式 C：直接调 GitHub API（任何能发 HTTP 请求的环境）

PUT `https://api.github.com/repos/xiaoyulg/daily-zaobao/contents/rules/<file>`，带 `Authorization: Bearer <TOKEN>`、当前文件 `sha`、base64 编码的新全文。

## 提交之后会自动发生什么（无需人工干预）

1. GitHub Actions（`rules-sync`）校验规则首行与字节数（< 40000 字节拒绝）；
2. 自动重写 `rules/manifest.json`：版本号、SHA256、字节数、更新时间、渠道地址；
3. 自动把本次规则原样存入 `rules/archive/` 并刷新 `archive/index.json`（同一 SHA 不重复入档）；
4. Cloudflare 站点缓存刷新（若遇托管质询会跳过，读取端有自愈比对）；
5. 所有端下次读取 `https://zaobao.sdgzu.edu.kg/api/rules/current` 就是新版本。

通常十余秒内全端一致。注意：机器人提交清单/归档时**不要加 `[skip ci]`**，否则 Cloudflare Workers Builds 会跳过部署。

## 各端怎么读规则（唯一入口）

先看版本：

```
GET https://zaobao.sdgzu.edu.kg/api/rules/version
```

取现行全文：

```
GET https://zaobao.sdgzu.edu.kg/api/rules/current
```

返回 JSON：`version` / `sha256` / `bytes` / `content`（规则全文）/ `updatedAt`。任何一方发现手里规则版本或 SHA 与 API 不一致，以 API 为准重新取。GitHub 侧权威来源是 `rules/manifest.json` 与其中 `file` 指向的文件。

## 版本升级

新版本用新文件名 `rules/zaobao-prompt-V4.x.md`（依此类推），不要覆盖旧文件。manifest 会自动指向最新版本；云端生成任务每次读 manifest 取现行规则，不写死版本号。当前历史：V4.1–V4.5 保留在 `rules/`，V4.6 自 2026-12-19 第 029 期起生效。

## 归档与检索

- 时间线与口径：`rules/ARCHIVE.md`；机器索引：`rules/archive/index.json`；快照：`rules/archive/YYYY-MM-DD_HHMM_Vx.y.md`（原样副本，只增不改）。
- 规则变更后工作流会自动调用 `rules/archive_rules.py`：生成快照、更新索引、在 `manifest.json` 写入 `archive` 指针；同一 SHA256 不会重复入档。
- 临时验证标记、调试占位不入档。
- 查历史：`grep -rn "关键词" rules/archive/*.md`，或按文件名日期直接定位。
- 各端离线副本：`python3 rules/sync_rules.py --dir ~/.zaobao-rules --with-archive`（校验 SHA 后落盘，`--check` 只比对）。
- 想手工补档：`python3 rules/archive_rules.py --message "改了什么"`，可加 `--dry-run` 预览。
